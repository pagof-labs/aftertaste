// The consequences whose target can be in any status
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { page, nextMessage, startEngine, loadInBuilder, saveEntity, findEntity, play } = require("./helper.cjs");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Variable } = require("../aftertaste/brew/engine/adb/entities/variable");
const { Word } = require("../aftertaste/brew/engine/adb/entities/word");

const save = async (type, data) => (await saveEntity(type, data)).savedId;
const labelOf = (Entity, name) => Entity.findByName(name).getStatus().label;

const ids = {};

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", () => page.send("keypress-enter"));
  await loadInBuilder(await page.invoke("create-new-story"));
  const room = Location.findByName("start");
  ids.room = room.StatusId;
  ids.night = await save("location-status", { label: "night", LocationId: room.id });

  const book = await save("thing", { name: "book", LocationId: room.id, visible: true });
  ids.book = Thing.findById(book).StatusId;
  ids.bookOld = await save("thing-status", { label: "old", ThingId: book });

  const elf = await save("character", { name: "elf", LocationId: room.id, visible: false });
  ids.elf = Character.findById(elf).StatusId;
  ids.elfAngry = await save("character-status", { label: "angry", CharacterId: elf });

  for (const text of ["study", "reset", "mend", "bend"]) ids[text] = await save("word", { text, type: "_1_action" });

  const shared = { ComplementStatusId: ids.book, anyStatus: true };
  const onElf = { ActionId: ids.study, BeforeStatusId: ids.elf, afterVisibility: true, afterText: "An elf!" };
  ids.row = await save("thing-on-character", { ...shared, ...onElf });
  await save("thing-on-location", { ...shared, ActionId: ids.reset, BeforeStatusId: ids.room, AfterStatusId: ids.room });
  await save("thing-on-thing", { ...shared, ActionId: ids.mend, BeforeStatusId: ids.book, AfterStatusId: ids.book });
  await save("thing-on-character", { ...shared, ...onElf, ActionId: ids.bend, anyStatus: false });

  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", await page.invoke("save-story-zip"));
  await prompt;
});

test("any status: it is saved in the story", async () => {
  assert.equal((await findEntity("thing-on-character", ids.row)).anyStatus, true);
});

test("any status: a character becomes visible whatever its status is, and keeps it", async () => {
  for (const [statusId, label] of [[ids.elf, "initial"], [ids.elfAngry, "angry"]]) {
    Character.findByName("elf").update({ StatusId: statusId, visible: false });
    assert.ok((await play("study book")).includes("An elf!"));
    assert.equal(Character.findByName("elf").visible, true);
    assert.equal(labelOf(Character, "elf"), label);
  }
});

test("any status: without it the status must be the exact one", async () => {
  Character.findByName("elf").update({ StatusId: ids.elfAngry, visible: false });
  assert.ok(!(await play("bend book")).includes("An elf!"));
  assert.equal(Character.findByName("elf").visible, false);
});

test("any status: a location can go back to the initial status", async () => {
  Location.findByName("start").update({ StatusId: ids.night });
  await play("reset book");
  assert.equal(labelOf(Location, "start"), "initial");
});

test("any status: an inherited consequence on the thing itself still leads to the initial status", async () => {
  Thing.findByName("book").update({ StatusId: ids.bookOld });
  await play("mend book");
  assert.equal(labelOf(Thing, "book"), "initial");
});

// the supplement /////////////////////////////////////////////////////////////////////////////////////////////////////////

const addSupplements = async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  const room = Location.findByName("start");
  const own = { room: room.StatusId };
  for (const [type, Entity, name, label] of [
    ["thing", Thing, "door", "jammed"],
    ["thing", Thing, "key", "rusty"],
    ["character", Character, "elf", "angry"],
  ]) {
    const id = await save(type, { name, LocationId: room.id, visible: true, ...(type === "thing" ? { takeable: true } : {}) });
    own[name] = Entity.findById(id).StatusId;
    own[label] = await save(`${type}-status`, { label, [`${Entity.name}Id`]: id });
  }
  own.coins = await save("variable", { name: "coins", value: 0 });
  for (const text of ["open1", "open2", "open3", "open4", "open5"]) own[text] = await save("word", { text, type: "_2_action" });
  own.with = Word.findByText("with").id;

  const add = (verb, complement, supplement, data, type = "thing-thing-on-thing") =>
    save(type, {
      ActionId: own[verb],
      PrepositionId: own.with,
      ComplementStatusId: own[complement],
      SupplementStatusId: own[supplement],
      ...(type.endsWith("variable") ? {} : { BeforeStatusId: own[complement] }),
      ...data,
    });
  const any = { anySupplementStatus: true };
  own.row = await add("open1", "door", "key", { ...any, afterText: "General." });
  // a specific row, with another target
  await add("open2", "door", "key", { ...any, afterText: "General." });
  const onRoom = { BeforeStatusId: own.room, AfterStatusId: own.room };
  await add("open2", "door", "rusty", { ...onRoom, afterText: "Specific." }, "thing-thing-on-location");
  // own rows of the other status
  await add("open2", "jammed", "key", { ...any, afterText: "Stuck." });
  await add("open3", "door", "rusty", { afterText: "Specific." });
  await add("open3", "jammed", "key", { ...any, negated: true });
  await add("open4", "door", "key", { ...any, afterText: "General." });
  await add("open4", "jammed", "rusty", { negated: true });
  await add("open5", "door", "elf", { ...any, VariableId: own.coins, operator: "+", value: 2, afterText: "Paid." }, "thing-character-on-variable");

  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", await page.invoke("save-story-zip"));
  await prompt;
  return own;
};

test("any supplement: the exact status replaces any status, and the current status of the first name the inherited ones", async (t) => {
  const own = await addSupplements();
  /** The texts of the author which are printed */
  const tryOpen = async (verb, door, key) => {
    Thing.findByName("door").update({ StatusId: own[door] });
    Thing.findByName("key").update({ StatusId: own[key] });
    const printed = await play(`${verb} door with key`);
    return ["General.", "Specific.", "Stuck."].filter((text) => printed.includes(text));
  };

  await t.test("any supplement: it is saved, applies in every status, and is inherited", async () => {
    assert.equal((await findEntity("thing-thing-on-thing", own.row)).anySupplementStatus, true);
    for (const door of ["door", "jammed"]) {
      for (const key of ["key", "rusty"]) assert.deepEqual(await tryOpen("open1", door, key), ["General."]);
    }
  });

  await t.test("any supplement: a specific row replaces it, also with another target", async () => {
    assert.deepEqual(await tryOpen("open2", "door", "key"), ["General."]);
    assert.deepEqual(await tryOpen("open2", "door", "rusty"), ["Specific."]);
  });

  await t.test("any supplement: an own one replaces all the inherited ones, also if it is negated", async () => {
    for (const key of ["key", "rusty"]) assert.deepEqual(await tryOpen("open2", "jammed", key), ["Stuck."]);
    assert.deepEqual(await tryOpen("open3", "door", "rusty"), ["Specific."]);
    assert.deepEqual(await tryOpen("open3", "jammed", "rusty"), []);
  });

  await t.test("any supplement: a negated specific row replaces only its status", async () => {
    assert.deepEqual(await tryOpen("open4", "jammed", "key"), ["General."]);
    assert.deepEqual(await tryOpen("open4", "jammed", "rusty"), []);
  });

  await t.test("any supplement: a character, with a variable as the target", async () => {
    for (const status of ["elf", "angry"]) {
      Character.findByName("elf").update({ StatusId: own[status] });
      assert.ok((await play("open5 door with elf")).includes("Paid."));
    }
    assert.equal(Variable.findById(own.coins).value, 4);
  });
});
