// The names which the player does not know yet are not understood, as if the story did not have them
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { page, startEngine, startGame, answerNext, play } = require("./helper.cjs");
const story = require("../aftertaste/brew/engine/game/story");
const knowledge = require("../aftertaste/brew/engine/processing/parsing/knowledge");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Word, WordEntityType, WordType } = require("../aftertaste/brew/engine/adb/entities/word");
const { KIND_FLAGS } = require("../aftertaste/brew/engine/adb/word-kinds");

let saved;
before(async () => {
  page.on("save-game", (name, contents) => {
    saved = contents;
    return true;
  });
  page.on("load-saved-game", () => saved);
  await startEngine();
});

const UNKNOWN = ["I don't know what you're talking about."];
const goTo = (name) => story.getMainCharacter().setLocation(Location.findByName(name));

function addSynonym(text, canonicalText, kind) {
  const word = Word.create({ text, type: WordType.name, [KIND_FLAGS[kind]]: true });
  word.setCanonical(Word.findNameWord(canonicalText, kind));
}

/** The guard of test-presence.zip, whose name is not told */
async function startWithStranger() {
  await startGame("test-presence.zip");
  addSynonym("stranger", "guard", WordEntityType.character);
  const guard = Character.findByName("guard");
  guard.getStatus().update({ presence: "A stranger", reference: "the stranger", description: "Tall." });
  // the description of the location was printed before the change
  knowledge.clear();
  return guard;
}

test("what was never seen is not understood", async () => {
  await startGame("test.zip");
  // hidden in this location, in another one, a character and a location
  for (const name of ["note", "pencil", "nix", "tower"]) {
    assert.deepEqual(await play(`examine ${name}`), UNKNOWN);
    // the reply repeated the name, but this does not count
    assert.deepEqual(await play(`examine ${name}`), UNKNOWN);
  }
  // exactly as with words which do not exist: "glass" is known, because it is a synonym of the window
  assert.deepEqual(await play("examine glass shard"), UNKNOWN);
  assert.deepEqual(await play("examine foo bar"), UNKNOWN);
});

test("an unknown name typed without a verb does not become known", async () => {
  await startGame("test.zip");
  assert.deepEqual(await play("pencil"), ['I don\'t know how to "pencil".']);
  assert.deepEqual(await play("examine pencil"), UNKNOWN);
});

test("what was seen is still understood when it is not here, also with its synonyms", async () => {
  await startGame("test.zip");
  addSynonym("crayon", "pencil", WordEntityType.thing);
  goTo("garden");
  await play("look");
  goTo("toolshed");
  assert.deepEqual(await play("examine pencil"), ["You can't see any pencil here."]);
  assert.deepEqual(await play("examine crayon"), ["You can't see any pencil here."]);
  Thing.findByName("garden").update({ visible: false }); // the one which is seen from here
  assert.deepEqual(await play("examine garden"), ["You can't see any garden here."]);
  assert.deepEqual(await play("examine note"), UNKNOWN);

  answerNext(true);
  await play("restart");
  assert.deepEqual(await play("examine pencil"), UNKNOWN);
});

test("what a text mentions is understood", async () => {
  await startGame("test.zip");
  Thing.findByName("tools")
    .getStatus()
    .update({ description: "A label says: PENCIL\nsharpener. Notes, towers." });
  await play("examine tools");
  assert.deepEqual(await play("examine pencil"), ["You can't see any pencil here."]);
  // only whole words
  assert.deepEqual(await play("examine note"), UNKNOWN);
  assert.deepEqual(await play("examine tower"), UNKNOWN);
});

test("the name of a character is not understood while the replies hide it", async () => {
  const guard = await startWithStranger();
  assert.equal((await play("examine stranger"))[0], "You examine the stranger.");
  assert.deepEqual(await play("examine guard"), UNKNOWN);
  guard.getStatus().update({ reference: "the guard" });
  assert.equal((await play("examine guard"))[0], "You examine the guard.");
  // it is not forgotten
  guard.getStatus().update({ reference: "the stranger" });
  assert.equal((await play("examine guard"))[0], "You examine the stranger.");
});

test("a text can reveal the name of a character", async () => {
  await startWithStranger();
  Thing.findByName("lamp").getStatus().update({ description: "Property of the guard." });
  assert.deepEqual(await play("examine guard"), UNKNOWN);
  await play("examine lamp");
  assert.equal((await play("examine guard"))[0], "You examine the stranger.");
});

test("a hidden name does not answer a question", async () => {
  await startWithStranger();
  addSynonym("man", "guard", WordEntityType.character);
  addSynonym("man", "king", WordEntityType.character);
  const question = await play("examine man");
  assert.match(question[0], /^Which one do you mean: /);
  assert.deepEqual(await play("guard"), UNKNOWN);
  await play("examine man");
  assert.equal((await play("stranger"))[0], "You examine the stranger.");
});

test("a saved game remembers the names, and an older one knows all of them", async () => {
  await startGame("test.zip");
  goTo("garden");
  await play("look");
  goTo("toolshed");
  await play("save");
  answerNext(true);
  await play("restart");
  assert.deepEqual(await play("examine pencil"), UNKNOWN);
  await play("load");
  assert.deepEqual(await play("examine pencil"), ["You can't see any pencil here."]);
  assert.deepEqual(await play("examine note"), UNKNOWN);

  const { knowledge: names, ...older } = JSON.parse(saved);
  assert.ok(names.names.includes("thing:pencil"));
  saved = JSON.stringify(older);
  await play("load");
  assert.deepEqual(await play("examine note"), ["You can't see any note here."]);
  // also after it is saved again
  await play("save");
  await play("load");
  assert.deepEqual(await play("examine note"), ["You can't see any note here."]);
});

test("the unknown names are not understood in Japanese either", async () => {
  await startGame("test_ja.zip");
  Thing.findByName("手紙").update({ visible: false });
  knowledge.clear();
  assert.deepEqual(await play("手紙を調べる"), ["何のことか分かりません。"]);
  knowledge.read("古い手紙の話を聞いた。");
  assert.deepEqual(await play("手紙を調べる"), ["ここに手紙はありません。"]);
});
