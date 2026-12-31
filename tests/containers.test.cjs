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
  assert.match((await play("take lamp")).join(), /don't know what you're talking about/);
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

// put ////////////////////////////////////////////////////////////////////////////////////////////

test("put moves a carried thing in a container, also from another one", async () => {
  await createThings({ closed: ACCESS.reachable });
  await startGame();
  assert.deepEqual(await play("put ring in chest"), ["You put the ring in the chest."]);
  assert.equal(placeOf("ring"), "chest contents");
  assert.deepEqual(await play("put coin in sack"), ["You do not possess the coin."]);
  await play("take coin");
  assert.deepEqual(await play("put coin into bag"), ["You put the coin into the bag."]);
  assert.equal(placeOf("coin"), "bag contents");
  await play("take ring");
  await play("put ring in sack");
  assert.deepEqual(await play("put ring in sack"), ["The ring is already there."]);
});

test("put on a surface wants its preposition", async () => {
  await createThings({ chest: { container: "on" } });
  await startGame();
  assert.deepEqual(await play("put ring in chest"), ["You can't do that."]);
  assert.deepEqual(await play("put ring on chest"), ["You put the ring on the chest."]);
  assert.equal(placeOf("ring"), "chest contents");
  assert.deepEqual(await play("put sack on bag"), ["You can't do that."]);
});

test("nothing can be put in a closed container, in itself or if it cannot be dropped", async () => {
  const { ring } = await createThings();
  await save("thing", { id: ring.id, droppable: false });
  await startGame();
  assert.deepEqual(await play("put sack in chest"), ["You can't put anything in the chest."]);
  await play("open chest");
  assert.deepEqual(await play("put ring in chest"), ["You can't drop the ring."]);
  assert.deepEqual(await play("put sack in sack"), ["The sack can't be inside itself."]);
  await play("take bag");
  await play("put bag in sack");
  assert.equal(placeOf("bag"), "sack contents");
  assert.deepEqual(await play("put sack in bag"), ["The sack can't be inside itself."]);
  assert.equal(placeOf("sack"), "hero inventory");
});

test("the consequences of put happen after the move, and their conditions stop it", async () => {
  const { chest, ring, hero, wordId } = await createThings({ closed: ACCESS.reachable });
  const money = await save("variable", { name: "money", value: 0 });
  const add = (type, data) =>
    save(type, {
      ActionId: wordId("put"),
      ComplementStatusId: ring.StatusId,
      PrepositionId: wordId("in"),
      SupplementStatusId: chest.StatusId,
      ...data,
    });
  const conditions = [{ type: "variable", VariableId: money.id, operator: ">=", value: 1 }];
  const text = { afterText: "The chest eats it.", otherwiseText: "The chest is not hungry." };
  const eat = await add("thing-thing-on-thing", { BeforeStatusId: ring.StatusId, conditions, ...text });
  await startGame();
  assert.deepEqual(await play("put ring in chest"), ["The chest is not hungry."]);
  assert.equal(placeOf("ring"), "sack contents");
  const { Variable } = require("../aftertaste/brew/engine/adb/entities/variable");
  Variable.findByName("money").update({ value: 1 });
  assert.deepEqual(await play("put ring in chest"), ["You put the ring in the chest.", "The chest eats it."]);
  assert.equal(placeOf("ring"), "chest contents");

  // a consequence can move it elsewhere
  const { ThingThingOnThing } = require("../aftertaste/brew/engine/adb/entities/thing-thing-on-thing");
  ThingThingOnThing.findById(eat.id).update({ ToLocationId: hero.LocationId });
  await play("take ring");
  await play("put ring in chest");
  assert.equal(placeOf("ring"), "start");
});

test("put with something which is not a container, or is closed, only has the consequences of the author", async () => {
  const { hero, chest, ring, wordId } = await createThings();
  const stone = await save("thing", { name: "stone", LocationId: hero.LocationId, visible: true });
  for (const { StatusId } of [stone, chest]) {
    await save("thing-thing-on-thing", {
      ActionId: wordId("put"),
      ComplementStatusId: ring.StatusId,
      PrepositionId: wordId("in"),
      SupplementStatusId: StatusId,
      BeforeStatusId: ring.StatusId,
      afterText: "It clicks.",
    });
  }
  await startGame();
  for (const name of ["stone", "chest"]) {
    assert.deepEqual(await play(`put ring in ${name}`), [`You put the ring in the ${name}.`, "It clicks."]);
    assert.equal(placeOf("ring"), "sack contents");
  }
  assert.deepEqual(await play("put sack in stone"), ["You can't do that."]);
});

/** Makes the open story as one of an older version, without the verb */
const removePut = () => {
  for (const word of Word.findAll()) if (word.getCanonical()?.text === "put") word.destroy();
};

test("an older story gets put with its first container, and keeps the words of the author", async () => {
  removePut();
  const own = await save("word", { text: "insert", type: "_2_action" });
  const { savedId, changed } = await saveEntity("thing", { name: "chest", LocationId: room.id, container: "in" });
  const [put, ...others] = changed.find(({ type }) => type === "word").rows.filter(({ type }) => type !== "name");
  assert.deepEqual([put.text, put.type, put.complementPosition, others], ["put", "_2_action", "inventory", []]);
  assert.equal((await findEntity("word", own.id)).CanonicalId, own.id);
  assert.deepEqual((await all("word")).filter(({ text }) => text === "put").length, 1);
  await page.invoke("undo");
  assert.deepEqual([await thing(savedId), Word.findByText("put")], [null, null]);
});

test("the put of the author is not changed", async () => {
  removePut();
  const insert = await save("word", { text: "insert", type: "_2_action" });
  const put = await save("word", { text: "put", type: "_2_action", CanonicalId: insert.id });
  await createChest();
  const words = (await all("word")).filter(({ text }) => text === "put");
  assert.deepEqual(words.map(({ id, CanonicalId }) => [id, CanonicalId]), [[put.id, insert.id]]);
});

test("put in Japanese, with the two names in both orders", async () => {
  await page.invoke("update-story-descriptor", { locale: "japanese" });
  const { sack, ring, chest } = await createThings({ closed: ACCESS.reachable });
  for (const [{ id }, name] of [[ring, "指輪"], [chest, "箱"], [sack, "袋"]]) await save("thing", { id, name });
  await startGame();
  const ringPlace = () => Thing.findByName("指輪").getLocation().name;
  for (const [input, place] of [
    ["箱に指輪を入れる", "箱 contents"],
    ["指輪を取る", "hero inventory"],
    ["指輪を袋に入れて", "袋 contents"],
    ["箱に指輪を置く", "箱 contents"],
  ]) {
    await play(input);
    assert.equal(ringPlace(), place, input);
  }
  assert.deepEqual(await play("袋を袋に入れる"), ["袋をそれ自身の中に入れることはできません。"]);
});

// take ... from ////////////////////////////////////////////////////////////////////////////////////

test("take from a container takes only what is inside it, at any depth", async () => {
  await createThings({ closed: ACCESS.reachable });
  await startGame();
  assert.deepEqual(await play("take ring from chest"), ["You can't see any ring in the chest."]);
  assert.deepEqual(await play("take can of beer from chest"), ["You can't see any can of beer in the chest."]);
  assert.deepEqual(await play("take coin from chest"), ["You take the coin."]);
  assert.deepEqual(await play("get lamp from chest"), ["You take the lamp."]);
  assert.deepEqual(await play("take lamp from chest"), ["You can't see any lamp in the chest."]);
  assert.deepEqual(await play("take ring from sack"), ["You take the ring."]);
  assert.deepEqual(["coin", "lamp", "ring"].map(placeOf), Array(3).fill("hero inventory"));
});

test("take from what is closed, out of reach, not here or not a container", async () => {
  const { chest, lamp } = await createThings();
  await save("thing", { name: "stone", LocationId: chest.LocationId, visible: true });
  await startGame();
  await play("open chest");
  Thing.findByName("chest").getStatus().update({ contents: ACCESS.hidden });
  // it does not say if the lamp is there
  assert.deepEqual(await play("take lamp from chest"), ["You can't take anything from the chest."]);
  assert.deepEqual(await play("take lamp from stone"), ["You can't do that."]);
  assert.deepEqual(await play("take lamp from start"), ["You can't do that."]);
  Thing.findByName("chest").getStatus().update({ contents: ACCESS.visible });
  assert.deepEqual(await play("take lamp from chest"), ["You can't reach the lamp."]);
  assert.deepEqual(await play("take coin from bag"), ["You can't reach the bag."]);
  Thing.findByName("chest").update({ visible: false });
  assert.deepEqual(await play("take lamp from chest"), ["You can't see any chest here."]);
  assert.equal(Thing.findById(lamp.id).getLocation().name, "chest contents");
});

test("take from chooses between two things with the same synonym, and between two containers", async () => {
  const { chest, bag, lamp, coin, ring } = await createThings({ closed: ACCESS.reachable });
  await save("thing", { id: bag.id, LocationId: chest.LocationId });
  const addSynonym = async (text, { name }) => {
    const canonical = (await all("word")).find((word) => word.text === name);
    await save("word", { text, type: "name", CanonicalId: canonical.id, isThing: true });
  };
  for (const thingWithSynonym of [lamp, coin, ring]) await addSynonym("treasure", thingWithSynonym);
  for (const container of [chest, bag]) await addSynonym("box", container);
  await startGame();
  assert.match((await play("take treasure")).join(), /^Which one do you mean/);
  assert.deepEqual(await play("take treasure from sack"), ["You take the ring."]);
  assert.match((await play("take treasure from box")).join(), /^Which one do you mean: the chest or the bag\?/);
  assert.deepEqual(await play("the bag"), ["You take the coin."]);
});

test("take from has the consequences and the possibilities of take", async () => {
  const { lamp, wordId } = await createThings({ chest: { container: "on" } });
  await save("thing-on-thing", {
    ActionId: wordId("take"),
    ComplementStatusId: lamp.StatusId,
    BeforeStatusId: lamp.StatusId,
    afterText: "It is hot!",
  });
  await startGame();
  await play("examine chest");
  assert.deepEqual(await play("take ring from it"), ["You can't see any ring on the chest."]);
  await play("examine chest");
  assert.deepEqual(await play("take lamp from it"), ["You take the lamp.", "It is hot!"]);
});

test("the other verbs with one name do not accept a second one", async () => {
  await createThings({ closed: ACCESS.reachable });
  await startGame();
  for (const input of ["examine lamp from chest", "take lamp with chest", "drop ring in chest"]) {
    assert.deepEqual(await play(input), ["I can't understand."], input);
  }
});

test("take from in Japanese, with the two names in both orders", async () => {
  await page.invoke("update-story-descriptor", { locale: "japanese" });
  const { ring, chest, lamp } = await createThings({ closed: ACCESS.reachable });
  for (const [{ id }, name] of [[ring, "指輪"], [chest, "箱"], [lamp, "鍵"]]) await save("thing", { id, name });
  await startGame();
  assert.deepEqual(await play("箱から指輪を取る"), ["箱の中に指輪はありません。"]);
  for (const input of ["箱から鍵を取る", "鍵を箱から取って"]) {
    await play(input);
    assert.equal(placeOf("鍵"), "hero inventory", input);
    await play("箱に鍵を入れる");
  }
  assert.equal(placeOf("鍵"), "箱 contents");

  // it is not the box which is taken, and the answer completes the sentence
  for (const input of ["箱から取る", "箱から取って"]) {
    assert.deepEqual(await play(input), ["何を？"], input);
    assert.deepEqual(await play("指輪"), ["箱の中に指輪はありません。"]);
    await play(input);
    await play("鍵を");
    assert.equal(placeOf("鍵"), "hero inventory");
    await play("箱に鍵を入れる");
  }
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

/** Saves "rub ring", which answers "Yes." only if a condition on where a thing is is true */
async function addRub({ ring, wordId }, { id: ThingId }, LocationId, operator = "in") {
  const conditions = [{ type: "thing", ThingId, operator, LocationId }];
  const rub = await save("word", { text: "rub", type: "_1_action" });
  const target = { ComplementStatusId: ring.StatusId, BeforeStatusId: ring.StatusId };
  const texts = { afterText: "Yes.", otherwiseText: "No." };
  return save("thing-on-thing", { ActionId: rub.id, ...target, conditions, ...texts });
}

test("place condition: a thing is in a container, a location or an inventory, at any depth", async () => {
  const things = await createThings({ closed: ACCESS.reachable });
  const { hero, chest, coin, bag } = things;
  const { id } = await addRub(things, coin, chest.ContentsId);
  await startGame();
  const { ThingOnThing } = require("../aftertaste/brew/engine/adb/entities/thing-on-thing");
  /** Whether the coin is in each place, which must be the opposite of "is not in" */
  const getPlaces = async () => {
    const places = { chest: chest.ContentsId, bag: bag.ContentsId, start: hero.LocationId, hero: hero.InventoryId };
    const found = [];
    for (const [name, LocationId] of Object.entries(places)) {
      const answers = [];
      for (const operator of ["in", "not-in"]) {
        ThingOnThing.findById(id).update({ conditions: [{ type: "thing", ThingId: coin.id, operator, LocationId }] });
        answers.push((await play("rub ring")).at(-1));
      }
      assert.deepEqual(answers.toSorted(), ["No.", "Yes."], name);
      if (answers[0] === "Yes.") found.push(name);
    }
    return found;
  };
  // in the bag, which is in the chest, which is in the start location
  assert.deepEqual(await getPlaces(), ["chest", "bag", "start"]);
  await play("take bag");
  assert.deepEqual(await getPlaces(), ["bag", "hero"]);
  await play("take coin");
  assert.deepEqual(await getPlaces(), ["hero"]);
  await play("drop coin");
  assert.deepEqual(await getPlaces(), ["start"]);
});

test("place condition: it sees where the thing is before the action moves it", async () => {
  const { hero, lamp, wordId } = await createThings({ closed: ACCESS.reachable });
  await save("thing-on-thing", {
    ActionId: wordId("take"),
    ComplementStatusId: lamp.StatusId,
    BeforeStatusId: lamp.StatusId,
    conditions: [{ type: "thing", ThingId: lamp.id, operator: "not-in", LocationId: hero.InventoryId }],
    afterText: "It is warm.",
    otherwiseText: "Again?",
  });
  await startGame();
  assert.equal((await play("take lamp")).at(-1), "It is warm.");
  assert.equal(placeOf("lamp"), "hero inventory");
});

test("place condition: what cannot be saved", async () => {
  const things = await createThings();
  const { lamp, chest } = things;
  const rule = await addRub(things, lamp, chest.ContentsId);
  const [condition] = rule.conditions;
  for (const wrong of [{ operator: ">=" }, { ThingId: null }, { ThingId: 999 }, { LocationId: null }, { LocationId: 999 }]) {
    const conditions = [{ ...condition, ...wrong }];
    await assert.rejects(save("thing-on-thing", { id: rule.id, conditions }), JSON.stringify(wrong));
  }
  assert.deepEqual((await findEntity("thing-on-thing", rule.id)).conditions, [condition]);
});

test("place condition: what it refers to cannot be deleted, unless the consequence goes too", async () => {
  const things = await createThings();
  const { ring, sack, lamp } = things;
  const box = await save("thing", { name: "box", LocationId: room.id, container: "in", folder: "old" });
  const guard = await save("character", { name: "guard", LocationId: room.id });
  const rule = await addRub(things, box, room.id);
  const used = (name) => new RegExp(`"${name}" is used by a consequence of "ring" \\(initial\\)`);
  const setCondition = (ThingId, LocationId) =>
    save("thing-on-thing", { id: rule.id, conditions: [{ type: "thing", ThingId, operator: "in", LocationId }] });

  await assert.rejects(deleteEntity("thing", box.id), used("box"));
  await assert.rejects(saveChanges({ action: "delete-folder", path: "old" }), used("box"));
  assert.ok(await thing(box.id));
  await assert.rejects(deleteEntity("location", room.id), used("room"));
  assert.ok(await location(room.id));

  // the hidden locations go with their owners
  await setCondition(lamp.id, box.ContentsId);
  await assert.rejects(deleteEntity("thing", box.id), used("box contents"));
  await assert.rejects(save("thing", { id: box.id, container: null }), used("box contents"));
  assert.equal((await thing(box.id)).ContentsId, box.ContentsId);
  await setCondition(lamp.id, guard.InventoryId);
  await assert.rejects(deleteEntity("character", guard.id), used("guard inventory"));
  await deleteEntity("thing", box.id);

  // a condition of the ring on itself does not prevent deleting it
  await setCondition(ring.id, sack.ContentsId);
  await deleteEntity("thing", ring.id);
  assert.equal(await findEntity("thing-on-thing", rule.id), null);
});
