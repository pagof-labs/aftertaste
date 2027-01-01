// The names of the things, the locations and the characters, and the words which the player types for them
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const helper = require("./helper.cjs");
const { page, startEngine, startGame, play, answerNext, loadInBuilder, readStory, storyFiles } = helper;
const { saveChanges, saveEntity, deleteEntity } = helper;
const story = require("../aftertaste/brew/engine/game/story");
const knowledge = require("../aftertaste/brew/engine/processing/parsing/knowledge");
const { getEntityRepo } = require("../aftertaste/brew/engine/adb/aftertaste-adb");
const { getHiddenLocationIds } = require("../aftertaste/brew/engine/adb/containers");
const { getKinds, KINDS } = require("../aftertaste/brew/engine/adb/word-kinds");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");
const { CharacterStatus } = require("../aftertaste/brew/engine/adb/entities/character-status");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Word, WordType } = require("../aftertaste/brew/engine/adb/entities/word");

before(startEngine);

const idOf = (kind, name) => getEntityRepo(kind).findByName(name).id;
const goTo = (name) => story.getMainCharacter().setLocation(Location.findByName(name));

/** The words with a text, each with what it names and its canonical word: ["location thing: toolshed"] */
const wordsOf = (text) =>
  Word.findAllByWhere({ text, type: WordType.name }).map((word) => `${getKinds(word).join(" ")}: ${word.getCanonical().text}`);

const addThing = async (name, place = "tower") =>
  (await saveEntity("thing", { name, visible: true, takeable: true, LocationId: place && idOf("location", place) })).savedId;

async function addSynonym(text, canonical, flags) {
  await saveEntity("word", { text, type: WordType.name, CanonicalId: Word.findByText(canonical).id, ...flags });
}

test("each name of the test stories is a word", async () => {
  for (const file of storyFiles()) {
    await loadInBuilder(readStory(file));
    const hiddenIds = getHiddenLocationIds(Character.findAll(), Thing.findAll());
    for (const kind of KINDS) {
      for (const row of getEntityRepo(kind).findAll()) {
        const { id } = row;
        // the player types a variable only if it can be taken, with a name of its own
        const name = kind === "variable" ? row.itemName : row.name;
        if (kind === "variable" && !name) continue;
        assert.doesNotMatch(name, /\./, file);
        if (kind !== "location" || !hiddenIds.has(id)) assert.ok(Word.findNameWord(name, kind), `${file}: ${kind} ${name}`);
      }
    }
  }
});

test.describe("in the builder", () => {
  beforeEach(() => loadInBuilder(readStory("test.zip")));

  test("the dots of a name become spaces", async () => {
    for (const [kind, name, saved] of [
      ["thing", ".red.apple", "red apple"],
      ["location", " big.  lake ", "big lake"],
      ["character", "Dr. Jones", "Dr Jones"],
    ]) {
      const { savedId } = await saveEntity(kind, { name });
      assert.equal(getEntityRepo(kind).findById(savedId).name, saved);
      assert.deepEqual(wordsOf(saved), [`${kind}: ${saved}`]);
    }
  });

  test("a name is unique among the entities of the same type", async () => {
    for (const [kind, name, same] of [
      ["thing", "pencil", ".Pencil"],
      ["location", "tower", "Tower"],
      ["character", "nix", "NIX"],
    ]) {
      const { savedId } = await saveEntity(kind, { name: "other" });
      await assert.rejects(saveEntity(kind, { name: same }), new RegExp(`a ${kind} named "\\w+" already exists`));
      await assert.rejects(saveEntity(kind, { id: savedId, name: same }), /already exists/);
      // the same name in another case is still its own
      await saveEntity(kind, { id: idOf(kind, name), name: name.toUpperCase() });
    }
    await assert.rejects(saveEntity("thing", { name: " . " }), /missing name/);
  });

  test("the inventory of a character does not take the place of a location", async () => {
    await saveEntity("location", { name: "elf inventory" });
    await assert.rejects(saveEntity("character", { name: "elf" }), /there is a location with this name/);
    // a location is not an inventory because of its name
    assert.ok(story.locationPositions[idOf("location", "elf inventory")]);
    assert.ok(!story.locationPositions[idOf("location", "nix inventory")]);
  });

  test("a thing keeps its word when it moves, and when a location changes", async () => {
    const id = await addThing("garden gnome", "garden");
    await saveEntity("thing", { id, LocationId: idOf("location", "tower") });
    await saveEntity("location", { id: idOf("location", "garden"), name: "park" });
    assert.equal(Thing.findById(id).name, "garden gnome");
    assert.deepEqual(wordsOf("garden gnome"), ["thing: garden gnome"]);
  });

  test("a name has only one word, for all the types of entities", async () => {
    assert.deepEqual(wordsOf("toolshed"), ["thing location: toolshed"]);
    await saveEntity("character", { name: "toolshed" });
    assert.deepEqual(wordsOf("toolshed"), ["thing location character: toolshed"]);
    await deleteEntity("thing", idOf("thing", "toolshed"));
    assert.deepEqual(wordsOf("toolshed"), ["location character: toolshed"]);
    await saveEntity("location", { id: idOf("location", "toolshed"), name: "tool.shed" });
    assert.deepEqual([wordsOf("toolshed"), wordsOf("tool shed")], [["character: toolshed"], ["location: tool shed"]]);
    await deleteEntity("character", idOf("character", "toolshed"));
    assert.deepEqual(wordsOf("toolshed"), []);
  });

  test("a word which names nothing becomes the one of a new thing", async () => {
    const { id } = Word.findByText("wrench");
    assert.deepEqual(wordsOf("wrench"), [": wrench"]);
    await addThing("wrench");
    assert.deepEqual(wordsOf("wrench"), ["thing: wrench"]);
    assert.equal(Word.findNameWord("wrench", "thing").id, id);
  });

  test("the synonyms follow the entity which is renamed or deleted", async () => {
    await saveEntity("character", { name: "Rose" });
    const rose = await addThing("Rose");
    await addSynonym("lady", "Rose", { isCharacter: true });
    await addSynonym("flower", "Rose", { isThing: true });
    await addSynonym("rosy", "Rose", { isThing: true, isCharacter: true });

    await saveEntity("thing", { id: rose, name: "tulip" });
    assert.deepEqual(wordsOf("Rose"), ["character: Rose"]);
    assert.deepEqual(wordsOf("tulip"), ["thing: tulip"]);
    assert.deepEqual(wordsOf("lady"), ["character: Rose"]);
    assert.deepEqual(wordsOf("flower"), ["thing: tulip"]);
    assert.deepEqual(wordsOf("rosy").sort(), ["character: Rose", "thing: tulip"]);

    await deleteEntity("thing", rose);
    for (const text of ["tulip", "flower"]) assert.deepEqual(wordsOf(text), [], text);
    assert.deepEqual(wordsOf("rosy"), ["character: Rose"]);
  });

  test("a synonym cannot name what its canonical word does not", async () => {
    await addSynonym("crayon", "pencil", { isThing: true, isLocation: true });
    assert.deepEqual(wordsOf("crayon"), ["thing: pencil"]);
  });

  test("a thing can have the name which is a synonym of another one", async () => {
    await addThing("door", "garden");
    assert.deepEqual(wordsOf("door").sort(), ["thing: door", "thing: garden door", "thing: toolshed door"]);
  });
});

test.describe("in the game", () => {
  test("names with more words are understood", async () => {
    await loadInBuilder(readStory("test.zip"));
    const { savedId } = await saveEntity("location", { name: "big.lake" });
    await saveChanges(
      { action: "save", type: "thing", data: { name: "old red garden shed key", visible: true, LocationId: savedId } },
      { action: "save", type: "character", data: { name: "little.john", visible: true, LocationId: savedId } },
      { action: "save", type: "character", data: { id: idOf("character", "lazlo"), LocationId: savedId } },
    );
    const prompt = helper.nextMessage("terminal-open-input");
    page.on("terminal-press-enter", helper.pressEnter);
    await page.invoke("load-memory-zip", await page.invoke("save-story-zip"));
    await prompt;
    page.off("terminal-press-enter", helper.pressEnter);
    assert.match((await play("examine big lake"))[0], /^You examine the big lake\./);
    assert.match((await play("examine old red garden shed key"))[0], /^You examine the old red garden shed key\./);
    assert.match((await play("examine little john"))[0], /^You examine Little john\./);
  });

  test("the same word is the thing where it is visible, and the location inside it", async () => {
    await startGame("test.zip");
    const description = (entity) => entity.getStatus().description.trimEnd();
    const isAbout = async (entity) => assert.ok((await play("examine toolshed")).includes(description(entity)));
    await isAbout(Location.findByName("toolshed"));
    goTo("garden");
    await isAbout(Thing.findByName("toolshed"));
    Thing.findByName("toolshed").update({ visible: false });
    assert.deepEqual(await play("examine toolshed"), ["You can't see any toolshed here."]);
  });

  test("a thing and a character with the same name are not confused", async () => {
    await startGame("test.zip");
    const word = Word.create({ text: "rose", type: WordType.name, isThing: true, isCharacter: true });
    word.setCanonical(word);
    const place = Location.findByName("toolshed");
    const thing = Thing.create({ name: "rose", visible: true });
    thing.setLocation(place);
    thing.setStatus(Thing.findByName("pencil").getStatus());
    const character = Character.create({ name: "rose", visible: false });
    character.setLocation(place);
    // not the one of a character of the story, which can have another name for the player
    const status = CharacterStatus.create({ label: "initial", description: "Rose smiles." });
    status.setCharacter(character);
    character.setStatus(status);

    assert.equal((await play("examine rose"))[0], "You examine the rose.");
    // only the thing is known
    assert.ok(knowledge.knowsAs(word, "thing"));
    assert.ok(!knowledge.knowsAs(word, "character"));
    thing.update({ visible: false });
    assert.deepEqual(await play("examine rose"), ["You can't see any rose here."]);

    character.update({ visible: true });
    assert.equal((await play("examine rose"))[0], "You examine Rose.");
    assert.ok(knowledge.knowsAs(word, "character"));
  });
});

test.describe("the files in another format", () => {
  test("a saved game is refused, and the game goes on", async () => {
    let saved;
    const alerts = [];
    page.on("save-game", (name, contents) => {
      saved = contents;
      return true;
    });
    page.on("load-saved-game", () => saved);
    page.on("open-alert", (text) => alerts.push(text));
    await startGame("test.zip");
    await play("take cans of paint");
    await play("save");
    const { format, ...older } = JSON.parse(saved);
    assert.equal(format, 2);
    answerNext(true);
    await play("restart");

    const current = saved;
    saved = JSON.stringify(older);
    await play("load");
    assert.match(String(alerts), /old format/);
    assert.equal(Thing.findByName("paints").getLocation().name, "toolshed");
    saved = current;
    await play("load");
    assert.equal(Thing.findByName("paints").getLocation().name, "lazlo inventory");
  });

  test("a story is refused, and the open one stays open", async () => {
    await loadInBuilder(readStory("test-map.zip"));
    const title = story.descriptor.title;
    for (const [format, error] of [[undefined, /old format/], [1, /old format/], [3, /newer version/]]) {
      const zip = await JSZip.loadAsync(readStory("test.zip"));
      const [file] = zip.file(/story\.json$/);
      zip.file(file.name, JSON.stringify({ ...JSON.parse(await file.async("string")), format }));
      await assert.rejects(loadInBuilder(await zip.generateAsync({ type: "arraybuffer" })), error);
      assert.equal((await page.invoke("fetch-story")).descriptor.title, title);
    }
    // what is saved can be loaded
    await loadInBuilder(await page.invoke("save-story-zip"));
    await loadInBuilder(await page.invoke("create-new-story"));
  });
});
