// Undo and redo of what the builder changes
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { page, startEngine, readStory, loadInBuilder, saveChanges, saveEntity, deleteEntity, assertIndexes } = require("./helper.cjs");
const { ADB } = require("../aftertaste/adb/adb");
const story = require("../aftertaste/brew/engine/game/story");
const { i18n } = require("../aftertaste/core/i18n");
const { readImages } = require("../aftertaste/core/ui/story-zip");
const { MAX_STEPS } = require("../aftertaste/core/ui/ipc-handlers/history");

const IMAGE = `data:image/svg+xml;base64,${btoa("<svg/>")}`;
const all = (type) => page.invoke("fetch-entities", type);
const find = async (type, name) => (await all(type)).find((row) => row.name === name);
const undo = () => page.invoke("undo");
const redo = () => page.invoke("redo");

before(startEngine);
beforeEach(() => loadInBuilder(readStory("test.zip")));

/** Everything which is saved, without the sequences of the ids and the indexes */
async function getContents() {
  assertIndexes(ADB.dump());
  const { db, ...info } = JSON.parse(JSON.stringify(story.saveInfo()));
  const rows = Object.fromEntries(Object.entries(db.tables).map(([table, { by }]) => [table, by.id]));
  const images = (await readImages()).map(({ path, contents }) => [path, Buffer.from(contents).toString("base64")]);
  return { info, rows, images: images.sort(), locale: [i18n.locale, i18n.parseLocale] };
}

/** The page's copy of the rows, which must become the same as those of the engine */
async function assertResponse({ changed, deleted, story: info }, previous) {
  assert.deepEqual(info, await page.invoke("fetch-story"));
  for (const [type, oldRows] of Object.entries(previous)) {
    const rows = new Map(oldRows.map((row) => [row.id, row]));
    for (const row of changed.find((item) => item.type === type)?.rows ?? []) rows.set(row.id, row);
    for (const id of deleted.find((item) => item.type === type)?.ids ?? []) rows.delete(id);
    const sorted = [...rows.values()].sort((a, b) => a.id - b.id);
    assert.deepEqual(sorted, await all(type), type);
  }
}

const TYPES = ["location", "location-status", "location-x-location", "thing", "thing-status", "character", "word", "entity-folder"];
const getRows = async () => Object.fromEntries(await Promise.all(TYPES.map(async (type) => [type, await all(type)])));

async function assertUndoable(label, change) {
  const original = await getContents();
  await change();
  const changed = await getContents();
  assert.notDeepEqual(changed, original);
  for (let i = 0; i < 2; i++) {
    let rows = await getRows();
    const undone = await undo();
    assert.equal(undone.label, label);
    assert.deepEqual(await getContents(), original);
    await assertResponse(undone, rows);
    rows = await getRows();
    const redone = await redo();
    assert.equal(redone.label, label);
    assert.deepEqual(await getContents(), changed);
    await assertResponse(redone, rows);
  }
  await undo();
  assert.equal(await undo(), null);
  assert.deepEqual(await getContents(), original);
}

const CHANGES = {
  "a new thing": ["thing lamp", () => saveEntity("thing", { name: "lamp" })],
  "a renamed location, with its images": [
    "location park",
    async () => saveEntity("location", { ...(await find("location", "garden")), name: "park" }),
  ],
  "a deleted location, with its exits and images": [
    "location garden",
    async () => deleteEntity("location", (await find("location", "garden")).id),
  ],
  "a deleted folder": [
    "folder tower",
    () => saveChanges({ action: "delete-folder", path: "test story root folder/ambients/tower" }),
  ],
  "a new location in a direction": [
    "location cave",
    async () => {
      const north = (await all("word")).find(({ text }) => text === "northwest");
      const { StatusId } = await find("location", "garden");
      await saveChanges(
        { action: "save", type: "location", data: { id: -1, name: "cave" } },
        { action: "set-direction", statusId: StatusId, directionId: north.id, locationId: -1, verbId: null, withReverse: true }
      );
    },
  ],
  "the positions of many locations": [
    "position of 2 locations",
    () => saveChanges({ action: "set-location-positions", positions: { 1: { x: 90, y: 90 }, 3: { x: 70, y: 90 } } }),
  ],
  "a layer": ["layer of location tower", () => saveChanges({ action: "move-location-to-layer", id: 2, layers: 1 })],
  "an image": [
    "story",
    async () =>
      saveChanges({ action: "set-image", statusId: (await find("location", "garden")).StatusId, dataUrl: IMAGE }),
  ],
  "the language": ["language of the story", () => page.invoke("update-story-descriptor", { locale: "japanese" })],
  "the title": ["data of the story", () => page.invoke("update-story-descriptor", { title: "Another" })],
};

for (const [name, [label, change]] of Object.entries(CHANGES)) {
  test(`undo and redo: ${name}`, () => assertUndoable(label, change));
}

test("undo and redo: the main character", async () => {
  const other = (await all("character")).find(({ name }) => name !== story.mainCharacterName);
  await assertUndoable("main character", () => page.invoke("update-story-descriptor", { mainCharacterName: other.name }));
});

test("many steps are undone in the opposite order, and a new change forgets those to redo", async () => {
  const states = [await getContents()];
  for (const name of ["one", "two", "three"]) {
    await saveEntity("thing", { name });
    states.push(await getContents());
  }
  for (const state of states.slice(0, 3).reverse()) {
    await undo();
    assert.deepEqual(await getContents(), state);
  }
  await redo();
  assert.deepEqual(await getContents(), states[1]);
  await saveEntity("thing", { name: "four" });
  assert.equal(await redo(), null);
  assert.equal((await undo()).label, "thing four");
  assert.deepEqual(await getContents(), states[1]);
});

test("a failure and a save which changes nothing are not steps", async () => {
  const original = await getContents();
  const garden = await find("location", "garden");
  await saveEntity("location", garden);
  await assert.rejects(
    saveChanges({ action: "delete", type: "location", id: garden.id }, { action: "delete", type: "thing", id: 999 })
  );
  assert.deepEqual(await getContents(), original);
  assert.equal(await undo(), null);
});

test("a folder which is expanded is not a step, and stays as it is", async () => {
  await saveEntity("thing", { name: "lamp" });
  await saveChanges({ action: "set-folder-expansion", statuses: { story: false } });
  await undo();
  assert.equal(story.folderExpansion.story, false);
  await redo();
  assert.equal(story.folderExpansion.story, false);
  assert.ok(await find("thing", "lamp"));
  await undo();
  assert.equal(await undo(), null);
});

test("only another story clears the history, and not one which cannot be loaded", async () => {
  await saveEntity("thing", { name: "lamp" });
  await page.invoke("save-story-zip");
  await page.invoke("create-new-story"); // only its zip
  await assert.rejects(loadInBuilder(new ArrayBuffer(3)));
  assert.equal((await undo()).label, "thing lamp");
  await loadInBuilder(readStory("test-map.zip"));
  assert.equal(await undo(), null);
  assert.equal(await redo(), null);
});

test("the oldest steps are forgotten", async () => {
  for (let i = 0; i < MAX_STEPS + 5; i++) await page.invoke("update-story-descriptor", { title: `title ${i}` });
  let count = 0;
  while (await undo()) count++;
  assert.equal(count, MAX_STEPS);
  assert.equal(story.descriptor.title, "title 4");
});
