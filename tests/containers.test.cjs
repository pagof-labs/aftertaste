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
} = require("./helper.cjs");
const { ADB } = require("../aftertaste/adb/adb");
const containers = require("../aftertaste/brew/engine/adb/containers");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Word } = require("../aftertaste/brew/engine/adb/entities/word");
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
