// The consequences whose target can be in any status
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { page, nextMessage, startEngine, loadInBuilder, saveEntity, findEntity, play } = require("./helper.cjs");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");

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
