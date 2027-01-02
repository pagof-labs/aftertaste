// The command "transcript". The page records the texts: see also tests/web/transcript.spec.js
const { test, before, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { page, nextMessage, startEngine, startGame, play, answerNext } = require("./helper.cjs");
const story = require("../aftertaste/brew/engine/game/story");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Word, WordType } = require("../aftertaste/brew/engine/adb/entities/word");

let isSaved;
let saves;
const starts = [];
const onSave = () => {
  saves++;
  return isSaved;
};

before(async () => {
  page.on("start-transcript", (data) => starts.push(data));
  await startEngine();
});

beforeEach(() => {
  isSaved = true;
  saves = 0;
  page.on("save-transcript", onSave);
});

afterEach(() => page.off("save-transcript", onSave));

test("transcript asks the page to save it, and takes no turn", async () => {
  await startGame("test.zip");
  const { turns } = story;
  for (const input of ["transcript", "TRANSCRIPT"]) assert.deepEqual(await play(input), ["Transcript saved."], input);
  isSaved = false;
  assert.deepEqual(await play("transcript"), ["Save transcript aborted."]);
  assert.deepEqual([saves, story.turns], [3, turns]);
});

test("a transcript starts with the story, and goes on after a restart", async () => {
  await startGame("test.zip");
  starts.length = 0;
  answerNext(true);
  await play("restart");
  assert.deepEqual(starts, []);
  await startGame("test_ja.zip");
  const { title, version, author, refId } = story.descriptor;
  assert.deepEqual(starts, [{ title, version, author: starts[0].author, artifactId: refId.artifactId }]);
  assert.ok(starts[0].author.includes(author));
  assert.deepEqual(await play("トランスクリプト"), ["トランスクリプトを保存しました。"]);
});

test("the rest of the line goes on if the transcript is saved", async () => {
  await startGame("test.zip");
  const reply = await play("i and transcript. i");
  assert.deepEqual(reply.slice(1, 4), ["> transcript", "Transcript saved.", "> i"]);
  isSaved = false;
  assert.deepEqual(await play("transcript. i"), ["Save transcript aborted."]);
});

test("transcript does not change the last question", async () => {
  await startGame("test.zip");
  for (const name of ["big hammer", "small hammer"]) Thing.findByName(name).update({ visible: true });
  assert.match((await play("examine hammer"))[0], /^Which one do you mean/);
  await play("transcript");
  assert.equal((await play("big"))[0], "You examine the big hammer.");
});

test("a thing called transcript comes first", async () => {
  await startGame("test.zip");
  const word = Word.create({ text: "transcript", type: WordType.name, isThing: true });
  word.setCanonical(word);
  await play("transcript");
  assert.equal(saves, 0);
});

test("the live mode leaves transcript out of a line", async () => {
  await startGame("test.zip");
  page.send("watch-game", true);
  const results = [];
  for (const input of ["transcript", "look. transcript. i"]) {
    const result = nextMessage("command-result");
    await play(input);
    const [{ text, builtIn, success }] = await result;
    results.push([text, builtIn, success]);
  }
  page.send("watch-game", false);
  assert.deepEqual(results, [
    ["transcript", "transcript", true],
    ["look. i", "inventory", true],
  ]);
});
