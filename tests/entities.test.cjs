const { test, before, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  page,
  startEngine,
  loadInBuilder,
  readStory,
  assertIndexes,
  saveChanges,
  saveEntity: invokeSave,
  deleteEntity,
  findEntity: byId,
} = require("./helper.cjs");
const { ADB } = require("../aftertaste/adb/adb");
const { getEntityRepo } = require("../aftertaste/brew/engine/adb/aftertaste-adb");
const { WordType } = require("../aftertaste/brew/engine/adb/entities/word");
const { entityTypes } = require("../aftertaste/core/ui/ipc-handlers/entities/entity-types");
const { consequenceTypes } = require("../aftertaste/brew/engine/adb/consequence-types");

const all = (type) => page.invoke("fetch-entities", type);

/** The rows of a type in the `changed` list of a response */
const changedRows = ({ changed }, type) => changed.find((c) => c.type === type)?.rows ?? [];
const deletedIds = ({ deleted }, type) => deleted.find((d) => d.type === type)?.ids ?? [];

/** Checks that the page would be up to date after applying a response to `rowsBefore`: { type: rows } */
async function assertComplete(response, rowsBefore) {
  for (const [type, before] of Object.entries(rowsBefore)) {
    const rows = new Map(before.map((row) => [row.id, row]));
    for (const row of changedRows(response, type)) rows.set(row.id, row);
    for (const id of deletedIds(response, type)) rows.delete(id);
    const byRowId = (a, b) => a.id - b.id;
    assert.deepEqual([...rows.values()].sort(byRowId), (await all(type)).sort(byRowId), type);
  }
}

async function snapshot() {
  const rows = {};
  for (const type of Object.keys(entityTypes)) rows[type] = await all(type);
  return rows;
}

async function save(type, data) {
  const before = await snapshot();
  const response = await invokeSave(type, data);
  await assertComplete(response, before);
  return changedRows(response, type).find((row) => row.id === response.savedId);
}

async function remove(type, id) {
  const before = await snapshot();
  const response = await deleteEntity(type, id);
  await assertComplete(response, before);
  assert.ok(deletedIds(response, type).includes(id));
  assert.equal(await byId(type, id), null);
  return response;
}

/** Creates a row, updates one field and checks both times that it was stored. Returns the id */
async function createAndUpdate(type, data, change) {
  const { id } = await save(type, data);
  assert.ok(id);
  for (const [field, value] of Object.entries(data)) assert.equal((await byId(type, id))[field], value, field);
  await save(type, { ...data, id, ...change });
  for (const [field, value] of Object.entries(change)) assert.equal((await byId(type, id))[field], value, field);
  return id;
}

let action, preposition, direction, location, thing, character, textGroup;

const { hasKind } = require("../aftertaste/brew/engine/adb/word-kinds");

before(async () => {
  await startEngine();
  await loadInBuilder(await page.invoke("create-new-story"));

  const words = await page.invoke("fetch-entities", "word");
  action = words.find((w) => w.type === WordType._1_action);
  preposition = words.find((w) => w.type === WordType.preposition);
  direction = words.find((w) => w.type === WordType.direction);
  assert.ok(action && preposition && direction);

  location = await save("location", { name: "kitchen", folder: "story/locations" });
  thing = await save("thing", { name: "knife", visible: true, LocationId: location.id });
  character = await save("character", { name: "cook", visible: true, LocationId: location.id });
  textGroup = await save("text-group", { name: "pages", texts: [{ text: "one", position: 0 }] });
});

afterEach(() => assertIndexes(ADB.dump()));

test("words", () => createAndUpdate("word", { text: "slice", type: WordType._1_action }, { text: "carve" }));

test("folders", async () => {
  await save("entity-folder", { id: null, path: "story/other" });
  assert.ok((await page.invoke("fetch-entities", "entity-folder")).some((f) => f.path === "story/other"));
});

test("text groups add, change and delete their texts", async () => {
  const texts = async () =>
    (await page.invoke("fetch-entities", "text"))
      .filter((t) => t.TextGroupId === textGroup.id)
      .map(({ id, text, position }) => ({ id, text, position }));
  const [first] = await texts();
  await save("text-group", { id: textGroup.id, name: "pages", texts: [first, { text: "two", position: 1 }] });
  const both = await texts();
  assert.deepEqual(
    both.map((t) => t.text),
    ["one", "two"],
  );
  await save("text-group", { id: textGroup.id, name: "pages", texts: [{ ...both[1], text: "second" }] });
  assert.deepEqual(
    (await texts()).map((t) => t.text),
    ["second"],
  );
});

test("new things get an initial status and a word", async () => {
  const saved = await byId("thing", thing.id);
  assert.equal((await byId("thing-status", saved.StatusId)).label, "initial");
  const words = await page.invoke("fetch-entities", "word");
  assert.ok(words.some((w) => w.text === "knife" && w.isThing && !w.isLocation && !w.isCharacter));
});

test("the notes of the builder are saved, and are not in the saved games", async () => {
  const builder_notes = "To do:\n- a better name";
  const { id: wordId } = await save("word", { text: "chop", type: WordType._1_action });
  for (const [type, id] of Object.entries({ location: location.id, thing: thing.id, character: character.id, word: wordId })) {
    assert.equal((await byId(type, id)).builder_notes, null, type);
    await save(type, { id, builder_notes });
    const row = getEntityRepo(type).findById(id);
    assert.equal(row.builder_notes, builder_notes, type);
    if (row.toDelta) assert.ok(!("builder_notes" in row.toDelta()), type);
    await save(type, { id, builder_notes: "" });
    assert.equal((await byId(type, id)).builder_notes, null, type);
  }
});

const OWNERS = { thing: () => thing, location: () => location, character: () => character };

for (const kind of Object.keys(OWNERS)) {
  const ownerField = `${kind[0].toUpperCase()}${kind.slice(1)}Id`;

  test(`${kind} statuses and their possibilities`, async () => {
    const id = await createAndUpdate(
      `${kind}-status`,
      { label: "broken", description: "It is broken.", [ownerField]: OWNERS[kind]().id },
      { label: "fixed" },
    );
    const possibility = await createAndUpdate(
      `${kind}-status-possibility`,
      { StatusId: id, ActionId: action.id, possible: false, important: false, feedback: "No." },
      { possible: true },
    );
    await remove(`${kind}-status-possibility`, possibility);
    await remove(`${kind}-status`, id);
  });
}

test("entities can be moved to another location", async () => {
  const other = await save("location", { name: "cellar" });
  for (const [type, entity] of [
    ["thing", thing],
    ["character", character],
  ]) {
    const { id, name } = await byId(type, entity.id);
    await save(type, { id, name, LocationId: other.id });
    assert.equal((await byId(type, id)).LocationId, other.id);
    assertIndexes(ADB.dump());
    await save(type, { id, name, LocationId: location.id });
  }
});

test("directions", async () => {
  const { StatusId } = await byId("location", location.id);
  const id = await createAndUpdate(
    "location-x-location",
    { FromStatusId: StatusId, DirectionId: direction.id, ToLocationId: location.id },
    { ToLocationId: null },
  );
  await remove("location-x-location", id);
});

for (const { type, owner, ownerColumn, supplement, target, isReceive, isTimed } of consequenceTypes) {
  test(`${type} consequences`, async () => {
    const statusOf = async (kind) => (await byId(kind, OWNERS[kind]().id)).StatusId;
    const data = {
      ...(isTimed ? { moment: "turn" } : { ActionId: action.id }),
      [ownerColumn]: await statusOf(owner),
      afterText: "Done.",
    };
    if (isReceive) {
      const given = (await all("variable"))[0] ?? (await save("variable", { name: "counter" }));
      data.GivenVariableId = given.id;
    }
    if (target === "variable") {
      const variable = (await all("variable"))[0] ?? (await save("variable", { name: "counter" }));
      Object.assign(data, { VariableId: variable.id, operator: "+", value: 1 });
    } else {
      Object.assign(data, { BeforeStatusId: await statusOf(target), AfterStatusId: await statusOf(target) });
    }
    if (supplement)
      Object.assign(data, { PrepositionId: preposition.id, SupplementStatusId: await statusOf(supplement) });
    await remove(type, await createAndUpdate(type, data, { afterText: "Changed." }));
  });
}

test("a failed save is rejected, and changes nothing", async () => {
  const before = ADB.dump();
  const { StatusId } = await byId("thing", thing.id);
  const failures = [
    ["thing-status", { label: "x", ThingId: 9999 }, /9999/],
    ["thing-status", { label: "x" }, /ThingId/],
    ["thing", { id: thing.id, name: "fork", LocationId: 9999 }, /9999/],
    ["thing", { id: thing.id, name: "  " }, /name/],
    ["location", { folder: "story/new" }, /name/],
    ["thing-status-possibility", { StatusId, ActionId: 9999 }, /9999/],
    ["entity-folder", { path: " // " }, /path/],
    ["nothing", { name: "x" }, /unknown/],
  ];
  const saved = JSON.stringify(before);
  for (const [type, data, error] of failures) await assert.rejects(invokeSave(type, data), error);
  await assert.rejects(deleteEntity("entity-folder", 1), /cannot be deleted/);
  await assert.rejects(deleteEntity("thing-status", 9999), /9999/);
  assert.equal(JSON.stringify(ADB.dump()), saved);
});

test("a character cannot take the inventory of another one", async () => {
  const other = await save("character", { name: "waiter" });
  await assert.rejects(invokeSave("character", { id: other.id, name: "cook" }), /already exists/);
  assert.equal((await byId("character", other.id)).name, "waiter");
});

test("the names are normalized, and the words follow the names", async () => {
  const wordOf = async (id) => (await byId("word", id)).text;
  const findWord = async (text, kind) => (await all("word")).find((w) => w.text === text && hasKind(w, kind))?.id;

  const lake = await save("location", { name: ".big..lake ", folder: "/story//lakes/" });
  assert.equal(lake.name, "big lake");
  assert.ok((await all("entity-folder")).some((f) => f.path === "story/lakes"));
  const lakeWord = await findWord("big lake", "location");
  await save("location", { id: lake.id, name: "pond" });
  assert.equal(await wordOf(lakeWord), "pond");

  const boat = await save("thing", { name: "old boat", LocationId: lake.id });
  const boatWord = await findWord("old boat", "thing");
  await save("thing", { id: boat.id, name: "new boat" });
  assert.equal(await wordOf(boatWord), "new boat");

  const fisher = await save("character", { name: "fisher", LocationId: lake.id, folder: "story/lakes" });
  const fisherWord = await findWord("fisher", "character");
  await save("character", { ...fisher, name: "sailor", folder: "" });
  assert.equal(await wordOf(fisherWord), "sailor");
  const inventory = await byId("location", fisher.InventoryId);
  assert.equal(inventory.name, "sailor inventory");
  assert.equal(inventory.folder, null);
});

test("a folder cannot be moved to a path which exists", async () => {
  const first = await save("entity-folder", { path: "a/x" });
  const second = await save("entity-folder", { path: "b/x" });
  assert.equal((await save("entity-folder", { path: "/a//x" })).id, first.id);
  await assert.rejects(invokeSave("entity-folder", { ...second, path: "a/x" }), /already exists/);
  assert.equal((await save("entity-folder", { ...second, path: "a/y" })).path, "a/y");
});

test("a word without a canonical word is its own", async () => {
  const main = await save("word", { text: "grab", type: WordType._1_action });
  assert.equal(main.CanonicalId, main.id);
  const synonym = await save("word", { text: "grasp", type: WordType._1_action, CanonicalId: main.id });
  assert.equal(synonym.CanonicalId, main.id);
  assert.equal((await save("word", { ...synonym, CanonicalId: null })).CanonicalId, synonym.id);
});

for (const [kind, ownerId] of Object.entries({ thing: "ThingId", location: "LocationId", character: "CharacterId" })) {
  test(`deleting a ${kind} status deletes what refers to it`, async () => {
    const owner = await byId(kind, OWNERS[kind]().id);
    const { id } = await save(`${kind}-status`, { label: "temporary", [ownerId]: owner.id });
    await save(kind, { id: owner.id, StatusId: id });
    const possibility = await save(`${kind}-status-possibility`, { StatusId: id, ActionId: action.id });
    const consequence = await save(`thing-on-${kind}`, {
      ActionId: action.id,
      ComplementStatusId: (await byId("thing", thing.id)).StatusId,
      BeforeStatusId: owner.StatusId,
      AfterStatusId: id,
    });
    const ofVerbAlone = await save(`zero-${kind}-on-character`, {
      ActionId: action.id,
      StatusId: id,
      BeforeStatusId: (await byId("character", character.id)).StatusId,
    });
    const directions = [];
    if (kind === "location") {
      directions.push(await save("location-x-location", { FromStatusId: id, DirectionId: direction.id }));
    }

    const response = await remove(`${kind}-status`, id);
    assert.deepEqual(deletedIds(response, `${kind}-status-possibility`), [possibility.id]);
    assert.deepEqual(deletedIds(response, `thing-on-${kind}`), [consequence.id]);
    assert.deepEqual(deletedIds(response, `zero-${kind}-on-character`), [ofVerbAlone.id]);
    assert.deepEqual(
      deletedIds(response, "location-x-location"),
      directions.map((d) => d.id),
    );
    // the current status is the initial one again
    assert.equal((await byId(kind, owner.id)).StatusId, owner.StatusId);
  });
}

const statusOf = async (kind, id) => (await byId(kind, id)).StatusId;
const hasWord = async (text, kind) =>
  (await all("word")).some((w) => w.text === text && hasKind(w, kind));

test("deleting a thing deletes its statuses, its consequences and its word", async () => {
  const cup = await save("thing", { name: "cup", LocationId: location.id });
  const word = (await all("word")).find((w) => w.text === "cup");
  await save("word", { text: "mug", type: WordType.name, isThing: true, CanonicalId: word.id });
  assert.ok(await hasWord("mug", "thing"));
  const cupStatus = await statusOf("thing", cup.id);
  const consequence = await save("thing-on-character", {
    ActionId: action.id,
    ComplementStatusId: cupStatus,
    BeforeStatusId: await statusOf("character", character.id),
  });
  const response = await remove("thing", cup.id);
  assert.deepEqual(deletedIds(response, "thing-status"), [cupStatus]);
  assert.deepEqual(deletedIds(response, "thing-on-character"), [consequence.id]);
  assert.ok(!(await hasWord("cup", "thing")));
  assert.ok(!(await hasWord("mug", "thing")));
});

test("deleting a location deletes the directions to it, and what was there has no location", async () => {
  const attic = await save("location", { name: "attic" });
  const box = await save("thing", { name: "box", LocationId: attic.id });
  const ghost = await save("character", { name: "ghost", LocationId: attic.id });
  const toAttic = await save("location-x-location", {
    FromStatusId: await statusOf("location", location.id),
    DirectionId: direction.id,
    ToLocationId: attic.id,
  });
  const boxStatus = await statusOf("thing", box.id);
  const consequence = await save("thing-on-thing", {
    ActionId: action.id,
    ComplementStatusId: boxStatus,
    BeforeStatusId: boxStatus,
    ToLocationId: attic.id,
    afterText: "It moves.",
  });
  const response = await remove("location", attic.id);
  assert.deepEqual(deletedIds(response, "location-x-location"), [toAttic.id]);
  assert.deepEqual(deletedIds(response, "location-status"), [attic.StatusId]);
  assert.equal((await byId("thing", box.id)).LocationId, null);
  assert.equal((await byId("character", ghost.id)).LocationId, null);
  const { ToLocationId, afterText } = await byId("thing-on-thing", consequence.id);
  assert.deepEqual([ToLocationId, afterText], [null, "It moves."]);
  assert.ok(!(await hasWord("attic", "location")));
});

test("deleting a character deletes its inventory", async () => {
  const guard = await save("character", { name: "guard", LocationId: location.id });
  await assert.rejects(deleteEntity("location", guard.InventoryId), /inventory of/);
  const key = await save("thing", { name: "key", LocationId: guard.InventoryId });
  const response = await remove("character", guard.id);
  assert.deepEqual(deletedIds(response, "location"), [guard.InventoryId]);
  assert.equal((await byId("thing", key.id)).LocationId, null);
  assert.ok(!(await hasWord("guard", "character")));
});

test("deleting a word deletes what needs it, and its synonyms stay", async () => {
  const main = await save("word", { text: "poke", type: WordType._1_action });
  const synonym = await save("word", { text: "prod", type: WordType._1_action, CanonicalId: main.id });
  const StatusId = await statusOf("thing", thing.id);
  const possibility = await save("thing-status-possibility", { StatusId, ActionId: main.id });
  const from = { FromStatusId: await statusOf("location", location.id), DirectionId: direction.id };
  const onlyVerb = await save("location-x-location", { ...from, VerbId: main.id });
  const both = await save("location-x-location", { ...from, VerbId: main.id, ToLocationId: location.id });
  const response = await remove("word", main.id);
  assert.deepEqual(deletedIds(response, "thing-status-possibility"), [possibility.id]);
  assert.deepEqual(deletedIds(response, "location-x-location"), [onlyVerb.id]);
  assert.equal((await byId("location-x-location", both.id)).VerbId, null);
  assert.equal((await byId("word", synonym.id)).CanonicalId, synonym.id);
  await remove("location-x-location", both.id);
});

test("deleting a text group deletes its texts, and the statuses stay", async () => {
  const group = await save("text-group", { name: "end", texts: [{ text: "The end", position: 0 }] });
  const [text] = (await all("text")).filter((t) => t.TextGroupId === group.id);
  const StatusId = await statusOf("location", location.id);
  await save("location-status", { id: StatusId, FinaleId: group.id });
  assert.deepEqual(deletedIds(await remove("text-group", group.id), "text"), [text.id]);
  assert.equal((await byId("location-status", StatusId)).FinaleId, null);
});

test("a memory is deleted with its text group or its character", async () => {
  const [first, second] = [await save("text-group", { name: "dream" }), await save("text-group", { name: "nightmare" })];
  const sleeper = await save("character", { name: "sleeper", LocationId: location.id });
  const remember = (group) => save("character-x-text-group", { CharacterId: sleeper.id, TextGroupId: group.id });
  const memories = [await remember(first), await remember(second)];
  assert.deepEqual(deletedIds(await remove("text-group", first.id), "character-x-text-group"), [memories[0].id]);
  assert.deepEqual(deletedIds(await remove("character", sleeper.id), "character-x-text-group"), [memories[1].id]);
  await remove("text-group", second.id);
});

test("what the story needs cannot be deleted", async () => {
  const { mainCharacterName, introId } = await page.invoke("fetch-story");
  const main = (await all("character")).find((c) => c.name === mainCharacterName);
  const { LocationId, folder } = main;
  const start = await save("location", { name: "start room" });
  await save("character", { id: main.id, LocationId: start.id, folder: "needed/deep" });
  const saved = JSON.stringify(ADB.dump());
  await assert.rejects(deleteEntity("character", main.id), /main character/);
  await assert.rejects(deleteEntity("location", start.id), /main character/);
  await assert.rejects(deleteEntity("text-group", introId), /intro/);
  await assert.rejects(deleteEntity("word", action.id), /reserved/);
  await assert.rejects(saveChanges({ action: "delete-folder", path: "needed" }), /main character/);
  await assert.rejects(saveChanges({ action: "delete-folder", path: "" }), /path/);
  assert.equal(JSON.stringify(ADB.dump()), saved);
  await save("character", { id: main.id, LocationId, folder });
});

test("a folder is deleted with its subfolders and entities", async () => {
  const room = await save("location", { name: "room", folder: "old/rooms" });
  const lamp = await save("thing", { name: "lamp", LocationId: room.id, folder: "old" });
  const maid = await save("character", { name: "maid", LocationId: room.id, folder: "old/rooms/people" });
  // not inside, although its name starts in the same way
  const other = await save("location", { name: "other room", folder: "older" });
  // the inventory of a character which is elsewhere
  const butler = await save("character", { name: "butler", folder: "older" });
  await save("location", { id: butler.InventoryId, folder: "old" });
  await saveChanges({ action: "set-folder-expansion", statuses: { "old/rooms": false, older: false } });

  const before = await snapshot();
  const response = await saveChanges({ action: "delete-folder", path: "old" });
  await assertComplete(response, before);
  assert.deepEqual(deletedIds(response, "thing"), [lamp.id]);
  assert.deepEqual(deletedIds(response, "character"), [maid.id]);
  assert.deepEqual(new Set(deletedIds(response, "location")), new Set([maid.InventoryId, room.id]));
  assert.ok(await byId("location", other.id));
  assert.equal((await byId("location", butler.InventoryId)).folder, "older");
  const paths = (await all("entity-folder")).map((f) => f.path);
  assert.ok(paths.includes("older") && !paths.some((p) => p === "old" || p.startsWith("old/")));
  assert.deepEqual(response.story.folderExpansion, { older: false });
  for (const [text, type] of [["room", "location"], ["lamp", "thing"], ["maid", "character"]])
    assert.ok(!(await hasWord(text, type)), text);
});

test("a story opened in the builder is returned with all its entities", async () => {
  const { story, ...entities } = await loadInBuilder(await page.invoke("save-story-zip"));
  assert.deepEqual(entities, await snapshot());
  assert.deepEqual(story, await page.invoke("fetch-story"));
});

// the last test, because it opens another story
test("the main character can be renamed", async () => {
  await loadInBuilder(readStory("test.zip"));
  const mainName = async () => (await page.invoke("fetch-story")).mainCharacterName;
  const characters = await all("character");
  const main = characters.find((c) => c.name === "lazlo");
  const other = characters.find((c) => c.id !== main.id);
  assert.equal(await mainName(), "lazlo");

  await save("character", { id: other.id, name: "other" });
  assert.equal(await mainName(), "lazlo");
  const response = await invokeSave("character", { id: main.id, name: "renamed" });
  assert.equal(await mainName(), "renamed");
  assert.deepEqual(response.story, await page.invoke("fetch-story"));

  await loadInBuilder(await page.invoke("save-story-zip"));
  assert.equal(await mainName(), "renamed");
  assert.equal((await byId("character", main.id)).name, "renamed");
});
