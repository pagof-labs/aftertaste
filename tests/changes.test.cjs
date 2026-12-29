// The operations which the forms of the builder send together
const { test, before, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { page, startEngine, loadInBuilder, saveChanges, saveEntity, findEntity, assertIndexes } = require("./helper.cjs");
const { ADB } = require("../aftertaste/adb/adb");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { TextGroup } = require("../aftertaste/brew/engine/adb/entities/text-group");
const { WordType } = require("../aftertaste/brew/engine/adb/entities/word");

const all = (type) => page.invoke("fetch-entities", type);
const image = (name) => page.invoke("fetch-image-file", name);
const IMAGE = `data:image/svg+xml;base64,${btoa("<svg/>")}`;

let newStory, action, north, south, cave, lake;

before(async () => {
  await startEngine();
  newStory = await page.invoke("create-new-story");
});

beforeEach(async () => {
  await loadInBuilder(newStory);
  const words = await all("word");
  action = words.find((w) => w.type === WordType._1_action);
  [north, south] = ["north", "south"].map((text) => words.find((w) => w.type === WordType.direction && w.text === text));
  const create = async (name) => findEntity("location", (await saveEntity("location", { name })).savedId);
  [cave, lake] = [await create("cave"), await create("lake")];
});

afterEach(() => assertIndexes(ADB.dump()));

const newStatus = (id, label) => ({ action: "save", type: "location-status", data: { id, label, LocationId: cave.id } });
const direction = (others) => ({
  action: "set-direction",
  statusId: cave.StatusId,
  directionId: north.id,
  verbId: null,
  ...others,
});
const directions = async () =>
  (await all("location-x-location")).map((row) => [row.FromStatusId, row.DirectionId, row.ToLocationId]);

test("the temporary ids are replaced in what follows", async () => {
  const { savedIds } = await saveChanges(
    { action: "save", type: "location", data: { ...cave, name: "grotto" } },
    newStatus(-1, "dark"),
    newStatus(-2, "lit"),
    { action: "save", type: "location-status-possibility", data: { StatusId: -1, ActionId: action.id } },
    {
      action: "save",
      type: "thing-character-on-location",
      data: { ActionId: action.id },
    },
  ).catch(() => ({ savedIds: null }));
  // the last one has no statuses, so nothing was saved
  assert.equal(savedIds, null);
  assert.equal((await findEntity("location", cave.id)).name, "cave");

  const response = await saveChanges(
    { action: "save", type: "location", data: { ...cave, name: "grotto" } },
    newStatus(-1, "dark"),
    newStatus(-2, "lit"),
    { action: "save", type: "location-status-possibility", data: { StatusId: -1, ActionId: action.id } },
    direction({ statusId: -2, locationId: lake.id }),
    { action: "set-image", statusId: -1, dataUrl: IMAGE },
  );
  const [, dark, lit, possibility] = response.savedIds;
  assert.ok(dark > 0 && lit > 0);
  assert.equal((await findEntity("location-status-possibility", possibility)).StatusId, dark);
  assert.deepEqual(await directions(), [[lit, north.id, lake.id]]);
  assert.equal(await image("grotto-dark.svg"), IMAGE);
});

test("a consequence can refer to two new statuses", async () => {
  const [hero] = await all("character");
  const status = (id, label) => ({ action: "save", type: "character-status", data: { id, label, CharacterId: hero.id } });
  const { savedIds } = await saveChanges(status(-1, "calm"), status(-2, "angry"), {
    action: "save",
    type: "character-on-character",
    data: { ActionId: action.id, ComplementStatusId: -1, BeforeStatusId: -1, AfterStatusId: -2 },
  });
  const [calm, angry, id] = savedIds;
  const { ComplementStatusId, BeforeStatusId, AfterStatusId } = await findEntity("character-on-character", id);
  assert.deepEqual([ComplementStatusId, BeforeStatusId, AfterStatusId], [calm, calm, angry]);
});

test("the images of a deleted location are deleted", async () => {
  await saveChanges(
    { action: "set-image", statusId: cave.StatusId, dataUrl: IMAGE },
    { action: "set-image", statusId: lake.StatusId, dataUrl: IMAGE },
  );
  await saveChanges({ action: "delete", type: "location", id: cave.id });
  assert.equal(await image("cave-initial.svg"), null);
  assert.equal(await image("lake-initial.svg"), IMAGE);
});

test("if an operation fails nothing is changed, not even by the previous ones", async (t) => {
  await saveChanges(newStatus(null, "dark"), direction({ locationId: lake.id, withReverse: true }));
  await saveChanges({ action: "set-image", statusId: cave.StatusId, dataUrl: IMAGE });
  const [hero] = await all("character");
  const saved = JSON.stringify(ADB.dump());
  const story = await page.invoke("fetch-story");

  const operations = [
    { action: "save", type: "character", data: { ...hero, name: "villain", folder: "story/new" } },
    { action: "save", type: "location", data: { ...cave, name: "grotto" } },
    newStatus(-1, "lit"),
    { action: "delete", type: "location-status", id: cave.StatusId },
    direction({ statusId: -1, locationId: null }),
  ];
  const failures = [
    [{ action: "delete", type: "location-status", id: 9999 }, /9999/],
    [{ action: "save", type: "thing-status", data: { label: "x", ThingId: -5 } }, /-5 was not saved/],
    [{ action: "set-image", statusId: 9999, dataUrl: IMAGE }, /9999/],
    [direction({ statusId: 9999 }), /9999/],
    [{ action: "explode" }, /unknown action/],
  ];
  const assertUnchanged = async () => {
    assert.equal(JSON.stringify(ADB.dump()), saved);
    assert.deepEqual(await page.invoke("fetch-story"), story);
    assert.equal(await image("cave-initial.svg"), IMAGE);
  };
  for (const [failure, error] of failures) {
    await assert.rejects(saveChanges(...operations, failure), error);
    await assertUnchanged();
  }

  // the images are the last step
  t.mock.method(require("jszip").prototype, "generateAsync", async () => {
    throw new Error("no memory");
  });
  await assert.rejects(saveChanges(...operations.slice(0, 2)), /no memory/);
  t.mock.restoreAll();
  await assertUnchanged();

  // the rows are still entities, and everything can be saved again
  assert.equal(typeof TextGroup.findAll()[0].getTexts, "function");
  await saveChanges(...operations);
  assert.equal((await page.invoke("fetch-story")).mainCharacterName, "villain");
});

test("what was deleted together with a status can be deleted again", async () => {
  const { savedIds } = await saveChanges(newStatus(-1, "dark"), {
    action: "save",
    type: "location-status-possibility",
    data: { StatusId: -1, ActionId: action.id },
  });
  const { deleted } = await saveChanges(
    { action: "delete", type: "location-status", id: savedIds[0] },
    { action: "delete", type: "location-status-possibility", id: savedIds[1] },
  );
  assert.deepEqual(deleted.find(({ type }) => type === "location-status-possibility").ids, [savedIds[1]]);
});

test("a direction can change also the one which leads back", async () => {
  const there = [cave.StatusId, north.id, lake.id];
  const back = [lake.StatusId, south.id, cave.id];
  await saveChanges(direction({ locationId: lake.id, withReverse: false }));
  assert.deepEqual(await directions(), [there]);
  await saveChanges(direction({ locationId: lake.id, withReverse: true }));
  assert.deepEqual(await directions(), [there, back]);

  // it moves with the target
  const start = (await all("location")).find(({ name }) => name === "start");
  await saveChanges(direction({ locationId: start.id, withReverse: true }));
  assert.deepEqual(await directions(), [
    [cave.StatusId, north.id, start.id],
    [start.StatusId, south.id, cave.id],
  ]);
  await saveChanges(direction({ locationId: null, withReverse: true }));
  assert.deepEqual(await directions(), []);
});

test("the way back is deleted only if no other status leads to the same location in the same direction", async () => {
  const { savedIds } = await saveChanges(newStatus(null, "dark"));
  const fromDark = (others) => direction({ statusId: savedIds[0], withReverse: true, ...others });
  const back = [lake.StatusId, south.id, cave.id];
  await saveChanges(direction({ locationId: lake.id, withReverse: true }), fromDark({ locationId: lake.id }));
  await saveChanges(direction({ locationId: null, withReverse: true }));
  assert.deepEqual((await directions()).sort(), [[savedIds[0], north.id, lake.id], back].sort());

  // another direction has its own way back
  await saveChanges(direction({ directionId: south.id, locationId: lake.id }), fromDark({ locationId: null }));
  assert.deepEqual(await directions(), [[cave.StatusId, south.id, lake.id]]);

  // both statuses at once
  await saveChanges(direction({ locationId: lake.id, withReverse: true }), fromDark({ locationId: lake.id }));
  await saveChanges(direction({ locationId: null, withReverse: true }), fromDark({ locationId: null }));
  assert.deepEqual(await directions(), [[cave.StatusId, south.id, lake.id]]);
});

test("a direction which leads to its own location has no way back", async () => {
  const loop = [cave.StatusId, north.id, cave.id];
  const oppositeLoop = [cave.StatusId, south.id, cave.id];
  // the way back from the previous target is deleted
  await saveChanges(direction({ locationId: lake.id, withReverse: true }));
  await saveChanges(direction({ locationId: cave.id, withReverse: true }));
  assert.deepEqual(await directions(), [loop]);

  // the opposite direction can lead there too, but it is independent
  await saveChanges(direction({ directionId: south.id, locationId: cave.id, withReverse: true }));
  assert.deepEqual(await directions(), [loop, oppositeLoop]);
  await saveChanges(direction({ locationId: null, withReverse: true }));
  assert.deepEqual(await directions(), [oppositeLoop]);
});

test("the locations have a position on the map, which changes with the first connection", async () => {
  const positions = async () => (await page.invoke("fetch-story")).locationPositions;
  const start = (await all("location")).find(({ name }) => name === "start");
  const inventory = (await all("location")).find(({ name }) => name === "hero inventory");
  const initial = await positions();
  assert.deepEqual(initial[start.id], { x: 0, y: 0, layer: 0 });
  assert.equal(initial[inventory.id], undefined);
  assert.ok(initial[cave.id].isLoose && initial[lake.id].isLoose);

  // the page receives them only if they change
  const { story } = await saveChanges(direction({ statusId: start.StatusId, locationId: cave.id, withReverse: true }));
  assert.deepEqual(story.locationPositions, { ...initial, [cave.id]: { x: 0, y: -11, layer: 0 } });
  assert.equal((await saveChanges(newStatus(null, "dark"))).story, undefined);

  // then only the user can move it
  await saveChanges({ action: "set-location-positions", positions: { [cave.id]: { x: 3, y: -21 } } });
  await saveChanges(direction({ statusId: start.StatusId, directionId: south.id, locationId: cave.id }));
  assert.deepEqual((await positions())[cave.id], { x: 3, y: -21, layer: 0 });

  // a location which was dragged stays there also with its first connection
  await saveChanges({ action: "set-location-positions", positions: { [lake.id]: { x: 50, y: 50 } } });
  await saveChanges(direction({ locationId: lake.id }));
  assert.deepEqual((await positions())[lake.id], { x: 50, y: 50, layer: 0 });

  // also if it was moved to another layer
  const lifted = await saveChanges({ action: "move-location-to-layer", id: lake.id, layers: 1 });
  assert.deepEqual(lifted.story.locationPositions[lake.id], { x: 50, y: 50, layer: 1 });
  await saveChanges(direction({ directionId: south.id, locationId: lake.id }));
  assert.deepEqual((await positions())[lake.id], { x: 50, y: 50, layer: 1 });

  await saveChanges({ action: "delete", type: "location", id: lake.id });
  assert.equal((await positions())[lake.id], undefined);
});

test("the positions do not change if an operation fails", async (t) => {
  const { error } = console;
  t.after(() => (console.error = error));
  console.error = () => {}; // the errors are expected
  const before = (await page.invoke("fetch-story")).locationPositions;
  const move = (positions) => ({ action: "set-location-positions", positions });
  const valid = move({ [cave.id]: { x: 1, y: 2 } });
  await assert.rejects(saveChanges(valid, move({ 9999: { x: 1, y: 2 } })), /not on the map/);
  await assert.rejects(saveChanges(valid, move({ [lake.id]: { x: 1.5, y: 2 } })), /wrong position/);
  const toLayer = (id, layers) => ({ action: "move-location-to-layer", id, layers });
  await assert.rejects(saveChanges(valid, toLayer(9999, 1)), /not on the map/);
  for (const layers of [0, 0.5, "1", undefined]) {
    await assert.rejects(saveChanges(valid, toLayer(cave.id, layers)), /wrong number of layers/);
  }
  await assert.rejects(saveChanges(newStatus(-1, "dark"), valid, { action: "wrong" }), /unknown action/);
  assert.deepEqual((await page.invoke("fetch-story")).locationPositions, before);
});

test("a direction can lead to a location which is created with it", async () => {
  const newLocation = (name) => ({ action: "save", type: "location", data: { id: -1, name, folder: "world/caves" } });
  const up = (await all("word")).find((w) => w.type === WordType.direction && w.text === "up");
  const start = (await all("location")).find(({ name }) => name === "start");
  const fromStart = (others) => direction({ statusId: start.StatusId, locationId: -1, ...others });

  const oneWay = await saveChanges(newLocation("dark tunnel"), fromStart({ withReverse: false }));
  const tunnel = await findEntity("location", oneWay.savedIds[0]);
  assert.equal(tunnel.name, "dark tunnel");
  assert.equal(tunnel.folder, "world/caves");
  assert.deepEqual(await directions(), [[start.StatusId, north.id, tunnel.id]]);
  assert.deepEqual(oneWay.story.locationPositions[tunnel.id], { x: 0, y: -11, layer: 0 });

  // it can be used twice, also from a new status
  const { savedIds, story } = await saveChanges(
    { action: "save", type: "location-status", data: { id: -2, label: "lit", LocationId: start.id } },
    newLocation("loft"),
    fromStart({ directionId: up.id, withReverse: true }),
    fromStart({ directionId: up.id, statusId: -2, withReverse: true })
  );
  const loft = await findEntity("location", savedIds[1]);
  const lofts = (await all("location")).filter(({ name }) => name === "loft");
  assert.equal(lofts.length, 1);
  assert.deepEqual(story.locationPositions[loft.id], { x: 0, y: 0, layer: 1 });
  const down = (await all("word")).find((w) => w.type === WordType.direction && w.text === "down");
  assert.deepEqual((await directions()).slice(1), [
    [start.StatusId, up.id, loft.id],
    [loft.StatusId, down.id, start.id],
    [savedIds[0], up.id, loft.id],
  ]);
});

test("a direction to a location which cannot be created changes nothing", async () => {
  const saved = JSON.stringify(ADB.dump());
  const save = (name) => ({ action: "save", type: "location", data: { id: -1, name } });
  await assert.rejects(saveChanges(save("lake"), direction({ locationId: -1, withReverse: true })), /"lake" already exists/);
  await assert.rejects(saveChanges(save("tunnel"), direction({ locationId: -3 })), /location -3 was not saved/);
  assert.equal(JSON.stringify(ADB.dump()), saved);
});

test("two locations cannot have the same name, unless they already had it", async () => {
  await saveEntity("location", { name: "dark cave" });
  await assert.rejects(saveEntity("location", { name: "dark cave" }), /already exists/);
  await assert.rejects(saveEntity("location", { ...lake, name: "cave" }), /already exists/);
  await saveEntity("location", { ...lake, name: "pond" });
  await saveEntity("location", { ...cave, name: "lake" });

  Location.findById(lake.id).update({ name: "lake" });
  await saveEntity("location", { ...lake, folder: "world" });
  assert.equal((await findEntity("location", lake.id)).folder, "world");
});
