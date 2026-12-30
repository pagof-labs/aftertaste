const { test, before, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  page,
  startEngine,
  loadInBuilder,
  assertIndexes,
  saveChanges,
  saveEntity,
  deleteEntity,
  findEntity,
  nextMessage,
  play,
  answerNext,
} = require("./helper.cjs");
const { ADB } = require("../aftertaste/adb/adb");
const containers = require("../aftertaste/brew/engine/adb/containers");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Word } = require("../aftertaste/brew/engine/adb/entities/word");
const SaveGame = require("../aftertaste/brew/engine/game/savegames/save-game");
const { StorySaveInfo } = require("../aftertaste/brew/engine/game/story-save-info");
const adbLoader = require("../aftertaste/brew/engine/archiving/loader/adb-loaders/adb-loader");

const all = (type) => page.invoke("fetch-entities", type);
const thing = (id) => findEntity("thing", id);
const location = (id) => findEntity("location", id);
const deletedIds = ({ deleted }, type) => deleted.find((item) => item.type === type)?.ids ?? [];

/** Saves an entity, and returns its row */
async function save(type, data) {
  const { savedId } = await saveEntity(type, data);
  return findEntity(type, savedId);
}

let room;

before(startEngine);

beforeEach(async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  room = await save("location", { name: "room" });
});

afterEach(() => assertIndexes(ADB.dump()));

const createChest = (data) => save("thing", { name: "chest", LocationId: room.id, container: "in", ...data });

test("a container gets a hidden location, which is not on the map and has no word", async () => {
  const response = await saveEntity("thing", { name: "chest", LocationId: room.id, container: "in", folder: "things" });
  const chest = await thing(response.savedId);
  const contents = await location(chest.ContentsId);
  assert.deepEqual([contents.name, contents.folder, contents.protected], ["chest contents", "things", true]);
  assert.equal(contents.StatusId ?? null, null);
  assert.ok(response.changed.find(({ type }) => type === "location").rows.some(({ id }) => id === contents.id));
  assert.equal(Word.findByText("chest contents"), null);
  const { locationPositions } = await page.invoke("fetch-story");
  assert.ok(locationPositions[room.id]);
  assert.ok(!locationPositions[contents.id]);
});

test("a thing which is not a container has no hidden location, and what the page sends does not matter", async () => {
  const stone = await save("thing", { name: "stone", LocationId: room.id, ContentsId: room.id });
  assert.deepEqual([stone.container, stone.ContentsId ?? null], [null, null]);
  const chest = await createChest();
  await save("thing", { id: chest.id, ContentsId: null });
  assert.equal((await thing(chest.id)).ContentsId, chest.ContentsId);
  await assert.rejects(save("thing", { name: "box", container: "under" }), /wrong container/);
});

test("the hidden location follows the name and the folder of the thing", async () => {
  const chest = await createChest();
  await save("thing", { id: chest.id, name: "big box", folder: "boxes" });
  const contents = await location(chest.ContentsId);
  assert.deepEqual([contents.name, contents.folder], ["big box contents", "boxes"]);

  await save("location", { name: "bag contents" });
  await assert.rejects(save("thing", { id: chest.id, name: "bag" }), /need the name "bag contents"/);
  await assert.rejects(save("thing", { name: "bag", container: "in" }), /need the name "bag contents"/);
  assert.equal((await thing(chest.id)).name, "big box");
});

test("only an empty container can be deleted, or become a normal thing", async () => {
  const chest = await createChest();
  const lamp = await save("thing", { name: "lamp", LocationId: chest.ContentsId });
  await assert.rejects(deleteEntity("thing", chest.id), /"chest" is not empty: it contains "lamp"/);
  await assert.rejects(save("thing", { id: chest.id, container: null }), /not empty/);
  await assert.rejects(deleteEntity("location", chest.ContentsId), /contents of "chest"/);
  // a surface can become a container and the other way round, with its contents
  assert.equal((await save("thing", { id: chest.id, container: "on" })).ContentsId, chest.ContentsId);

  await save("thing", { id: lamp.id, LocationId: room.id });
  const response = await saveEntity("thing", { id: chest.id, container: null });
  assert.deepEqual(deletedIds(response, "location"), [chest.ContentsId]);
  assert.equal((await thing(chest.id)).ContentsId, null);

  const { ContentsId } = await save("thing", { id: chest.id, container: "in" });
  assert.deepEqual(deletedIds(await deleteEntity("thing", chest.id), "location"), [ContentsId]);
});

test("a container cannot be inside itself, and a character cannot be inside a container", async () => {
  const chest = await createChest();
  const bag = await createChest({ name: "bag", LocationId: chest.ContentsId });
  await assert.rejects(save("thing", { id: chest.id, LocationId: chest.ContentsId }), /inside itself/);
  await assert.rejects(save("thing", { id: chest.id, LocationId: bag.ContentsId }), /inside itself/);
  await assert.rejects(save("character", { name: "genie", LocationId: chest.ContentsId }), /character cannot be inside/);
  assert.equal((await thing(chest.id)).LocationId, room.id);
});

test("undo and redo of a new container", async () => {
  const chest = await createChest();
  await page.invoke("undo");
  assert.deepEqual([await thing(chest.id), await location(chest.ContentsId)], [null, null]);
  await page.invoke("redo");
  assert.equal((await location((await thing(chest.id)).ContentsId)).name, "chest contents");
});

test("a folder is deleted with its containers and their contents", async () => {
  const chest = await createChest({ folder: "old" });
  const bag = await createChest({ name: "bag", folder: "old/bags", LocationId: chest.ContentsId });
  const coin = await save("thing", { name: "coin", folder: "old", LocationId: bag.ContentsId });
  const response = await saveChanges({ action: "delete-folder", path: "old" });
  assert.deepEqual(new Set(deletedIds(response, "thing")), new Set([chest.id, bag.id, coin.id]));
  assert.deepEqual(new Set(deletedIds(response, "location")), new Set([chest.ContentsId, bag.ContentsId]));
});

test("a folder is not deleted if the contents of a container are in another one", async () => {
  const chest = await createChest({ folder: "old" });
  await save("thing", { name: "coin", folder: "new", LocationId: chest.ContentsId });
  const stone = await save("thing", { name: "stone", folder: "old" });
  await assert.rejects(saveChanges({ action: "delete-folder", path: "old" }), /it contains "coin"/);
  assert.ok((await thing(chest.id)) && (await thing(stone.id)));
});

test("a hidden location in a deleted folder goes where its thing is", async () => {
  const chest = await createChest({ folder: "new" });
  await save("location", { id: chest.ContentsId, folder: "old" });
  await saveChanges({ action: "delete-folder", path: "old" });
  assert.equal((await location(chest.ContentsId)).folder, "new");
});

test("a status says what the player can do with the contents", async () => {
  const chest = await createChest();
  await save("thing-status", { id: chest.StatusId, contents: "hidden" });
  const open = await save("thing-status", { ThingId: chest.id, label: "open", contents: "reachable" });
  assert.equal((await findEntity("thing-status", chest.StatusId)).contents, "hidden");
  assert.equal(open.contents, "reachable");
  assert.equal((await save("thing-status", { id: open.id, contents: "" })).contents, null);
  await assert.rejects(save("thing-status", { id: open.id, contents: "locked" }), /wrong contents/);
});

test("the containers are in the story, and not in the saved games", async () => {
  const chest = await createChest();
  const lamp = await save("thing", { name: "lamp", LocationId: chest.ContentsId });
  const db = JSON.parse(JSON.stringify(ADB.dump()));
  const story = require("../aftertaste/brew/engine/game/story");
  adbLoader.load(StorySaveInfo.fromJSON({ ...JSON.parse(JSON.stringify(story.saveInfo())), db }));
  assert.equal(Thing.findById(chest.id).getContents().id, chest.ContentsId);
  assert.equal(Thing.findById(lamp.id).toDelta().locationName, "chest contents");
  assert.ok(!("ContentsId" in Thing.findById(chest.id).toDelta()));
});

test("what the player can do with the contents is inherited, except for the surfaces", () => {
  const { getAccess } = containers;
  const chest = { container: "in" };
  assert.equal(getAccess({}, { contents: "hidden" }), null);
  assert.equal(getAccess(chest, {}), "reachable");
  assert.equal(getAccess(chest, { contents: null }, { contents: "hidden" }), "hidden");
  assert.equal(getAccess(chest, { contents: "visible" }, { contents: "hidden" }), "visible");
  assert.equal(getAccess({ container: "on" }, { contents: "hidden" }), "reachable");
});

test("the containers around a place, also if they are in a circle", () => {
  const { getContainersAround, isInside, getHiddenLocationIds } = containers;
  const chest = { id: 1, LocationId: 10, ContentsId: 11 };
  const bag = { id: 2, LocationId: 11, ContentsId: 12 };
  const stone = { id: 3, LocationId: 12 };
  const things = [chest, bag, stone];
  assert.deepEqual(getContainersAround(12, things), [bag, chest]);
  assert.deepEqual([getContainersAround(10, things), getContainersAround(null, things)], [[], []]);
  assert.deepEqual([isInside(12, chest, things), isInside(11, bag, things)], [true, false]);
  assert.deepEqual(getContainersAround(12, [{ ...chest, LocationId: 12 }, bag]).length, 2);
  assert.deepEqual(getHiddenLocationIds([{ InventoryId: 5 }, {}], things), new Set([5, 11, 12]));
});

// the game ///////////////////////////////////////////////////////////////////////////////////////

const { ACCESS } = containers;

/** Plays the story which was prepared in the builder, from its beginning */
async function startGame() {
  const zip = await page.invoke("save-story-zip");
  const pressEnter = () => page.send("keypress-enter");
  page.on("terminal-press-enter", pressEnter);
  page.send("set-pauses", false); // the header is printed slowly
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", zip);
  await prompt;
  page.off("terminal-press-enter", pressEnter);
}

const placeOf = (name) => Thing.findByName(name).getLocation().name;

/** What is printed after the first line, which repeats what the engine did */
const playTexts = async (input) => (await play(input)).slice(1);

/**
 * In the start location, a chest which "open" opens, with a lamp and a bag; in the bag a coin. The hero has a sack with a ring
 */
async function createThings({ closed = ACCESS.hidden, chest: chestData = {} } = {}) {
  const hero = (await all("character")).find(({ name }) => name === "hero");
  const flags = { visible: true, takeable: true, droppable: true };
  const add = (name, LocationId, data) => save("thing", { name, LocationId, ...flags, ...data });
  const chest = await add("chest", hero.LocationId, { container: "in", takeable: false, ...chestData });
  await save("thing-status", { id: chest.StatusId, description: "A big chest.", contents: closed });
  const open = await save("thing-status", {
    ThingId: chest.id,
    label: "open",
    description: "An open chest.",
    contents: "reachable",
  });
  const words = await all("word");
  const wordId = (text) => words.find((word) => word.text === text).id;
  await save("thing-on-thing", {
    ActionId: wordId("open"),
    ComplementStatusId: chest.StatusId,
    BeforeStatusId: chest.StatusId,
    AfterStatusId: open.id,
    afterText: "It creaks.",
  });
  const lamp = await add("lamp", chest.ContentsId);
  const bag = await add("bag", chest.ContentsId, { container: "in" });
  const coin = await add("coin", bag.ContentsId);
  const sack = await add("sack", hero.InventoryId, { container: "in" });
  const ring = await add("ring", sack.ContentsId);
  return { hero, chest, open, lamp, bag, coin, sack, ring, wordId };
}

test("the contents of a closed container are unknown until it is opened", async () => {
  await createThings();
  await startGame();
  assert.match((await play("take lamp")).join(), /do not understand/);
  assert.deepEqual(await playTexts("examine chest"), ["A big chest."]);
  assert.deepEqual(await playTexts("open chest"), ["It creaks.", "In the chest: a lamp, a bag.", "In the bag: a coin."]);
  assert.deepEqual((await play("look")).join("\n").split("\n").filter((line) => /^In the/.test(line)), [
    "In the chest: a lamp, a bag.",
    "In the bag: a coin.",
  ]);
  assert.deepEqual(await play("take lamp"), ["You take the lamp."]);
  assert.equal(placeOf("lamp"), "hero inventory");
  assert.deepEqual(await play("take coin"), ["You take the coin."]);
  assert.deepEqual(await playTexts("examine bag"), ["", "There is nothing in the bag."]);
});

test("what is in a glass case can only be examined", async () => {
  const { lamp } = await createThings({ closed: ACCESS.visible });
  await save("thing-status", { id: lamp.StatusId, description: "It shines." });
  await startGame();
  assert.deepEqual(await playTexts("examine lamp"), ["It shines."]);
  assert.deepEqual(await play("take lamp"), ["You can't reach the lamp."]);
  // also what is in an open container inside it
  assert.deepEqual(await play("take coin"), ["You can't reach the coin."]);
  assert.deepEqual(await play("open bag"), ["You can't reach the bag."]);
  assert.deepEqual(await play("drop lamp"), ["You do not possess the lamp."]);
  assert.equal(placeOf("lamp"), "chest contents");
  // they were already visible: they are not listed again
  assert.deepEqual(await playTexts("open chest"), ["It creaks."]);
  assert.deepEqual(await play("take lamp"), ["You take the lamp."]);
});

test("a surface shows what is on it, and says when it is empty", async () => {
  await createThings({ chest: { container: "on" } });
  await startGame();
  assert.deepEqual(await playTexts("examine chest"), ["A big chest.", "On the chest: a lamp, a bag.", "In the bag: a coin."]);
  await play("take lamp");
  await play("take bag");
  assert.deepEqual(await playTexts("examine chest"), ["A big chest.", "There is nothing on the chest."]);
});

test("what is in a carried container can be dropped and taken out, unless it is closed", async () => {
  const { sack } = await createThings();
  await startGame();
  assert.deepEqual((await play("inventory")).join("\n").split("\n").at(-1), "In the sack: a ring.");
  assert.deepEqual(await play("take ring"), ["You take the ring."]);
  assert.equal(placeOf("ring"), "hero inventory");
  assert.deepEqual(await play("take ring"), ["You already own the ring."]);
  Thing.findByName("ring").setLocation(Thing.findByName("sack").getContents());
  assert.deepEqual(await play("drop ring"), ["You drop the ring."]);
  assert.equal(placeOf("ring"), "start");

  Thing.findByName("ring").setLocation(Thing.findByName("sack").getContents());
  Thing.findById(sack.id).getStatus().update({ contents: ACCESS.visible });
  assert.deepEqual(await play("drop ring"), ["You can't reach the ring."]);
  assert.deepEqual(await play("take ring"), ["You can't reach the ring."]);
});

test("take all and drop all ignore what is inside, which moves with its container", async () => {
  await createThings({ closed: ACCESS.reachable });
  await startGame();
  // the can of beer is in every new story
  assert.deepEqual(await play("take all"), ["You take the can of beer."]);
  assert.deepEqual((await play("drop all")).sort(), ["You drop the can of beer.", "You drop the sack."]);
  assert.deepEqual([placeOf("sack"), placeOf("ring")], ["start", "sack contents"]);
  assert.match((await play("look")).join("\n"), /You see: [^\n]*a sack[^\n]*\.\n(.*\n)*In the sack: a ring\./);
});

test("it can mean what is in a container", async () => {
  await createThings({ closed: ACCESS.reachable });
  await startGame();
  await play("examine coin");
  assert.deepEqual(await play("take it"), ["You take the coin."]);
  assert.deepEqual(await play("drop it"), ["You drop the coin."]);
});

test("what is in a carried container has the same effects as what is in the inventory, at any depth", async () => {
  const { sack, ring, bag, wordId } = await createThings({ closed: ACCESS.reachable });
  // the ring in the bag, and the bag in the sack
  await save("thing", { id: bag.id, LocationId: sack.ContentsId });
  await save("thing", { id: ring.id, LocationId: bag.ContentsId });
  const hum = await save("word", { text: "hum", type: "_0_action" });
  await save("zero-thing-on-thing", {
    ActionId: hum.id,
    StatusId: ring.StatusId,
    BeforeStatusId: ring.StatusId,
    afterText: "It glows.",
  });
  await save("thing-status-possibility", {
    StatusId: ring.StatusId,
    ActionId: wordId("examine"),
    possible: false,
    feedback: "The ring blinds you.",
  });
  await startGame();
  assert.deepEqual(await playTexts("hum"), ["It glows."]);
  assert.deepEqual(await playTexts("examine chest"), ["The ring blinds you."]);
  await play("drop sack");
  assert.deepEqual(await play("hum"), ["You can't do that."]);
  assert.deepEqual(await playTexts("examine chest"), ["A big chest.", "In the chest: a lamp."]);
});

test("a consequence cannot put a container inside itself", async () => {
  const { chest, bag, wordId } = await createThings({ closed: ACCESS.reachable });
  await save("thing-on-thing", {
    ActionId: wordId("close"),
    ComplementStatusId: chest.StatusId,
    BeforeStatusId: chest.StatusId,
    ToLocationId: bag.ContentsId,
    afterText: "It shakes.",
  });
  await startGame();
  assert.deepEqual(await playTexts("close chest"), ["It shakes."]);
  assert.equal(placeOf("chest"), "start");
});

test("an action with two names also shows the contents of the container which it opens", async () => {
  const { chest, open, ring, wordId } = await createThings();
  const unlock = await save("word", { text: "unlock", type: "_2_action" });
  await save("thing-thing-on-thing", {
    ActionId: unlock.id,
    ComplementStatusId: chest.StatusId,
    PrepositionId: wordId("with"),
    SupplementStatusId: ring.StatusId,
    BeforeStatusId: chest.StatusId,
    AfterStatusId: open.id,
  });
  await startGame();
  assert.deepEqual(await playTexts("unlock chest with ring"), ["In the chest: a lamp, a bag.", "In the bag: a coin."]);
});

test("a saved game and a restart restore where the contents are", async () => {
  await createThings({ closed: ACCESS.reachable });
  await startGame();
  await play("take bag");
  await play("take coin");
  const saved = SaveGame.saveFileContents();
  answerNext(true);
  await play("restart");
  assert.deepEqual([placeOf("bag"), placeOf("coin")], ["chest contents", "bag contents"]);
  SaveGame.loadFromFile(saved);
  assert.deepEqual([placeOf("bag"), placeOf("coin")], ["hero inventory", "hero inventory"]);
});

test("the contents in Japanese", async () => {
  const { i18n } = require("../aftertaste/core/i18n");
  await createThings({ closed: ACCESS.reachable });
  i18n.combinedLocale = "japanese";
  try {
    const chest = Thing.findByName("chest");
    assert.deepEqual(Thing.describeContents([chest]), ["chestの中にlamp、bagがあります。", "bagの中にcoinがあります。"]);
  } finally {
    i18n.combinedLocale = "ascii";
  }
});
