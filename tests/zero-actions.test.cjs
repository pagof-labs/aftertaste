// The consequences of the verbs used alone
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const { page, nextMessage, startEngine, readStory, loadInBuilder, saveEntity, play } = require("./helper.cjs");
const { zeroActionConsequences } = require("../aftertaste/brew/engine/adb/entities/zero-action-consequences");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");
const { CharacterStatusPossibility } = require("../aftertaste/brew/engine/adb/entities/character-status-possibility");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const story = require("../aftertaste/brew/engine/game/story");

const REFUSED = ["You can't do that."];
const save = async (type, data) => (await saveEntity(type, data)).savedId;
const labelOf = (Entity, name) => Entity.findByName(name).getStatus().label;

let ids, hero;

/** Adds a consequence of "rest", which only replies with a text unless `data` says more */
const add = (type, StatusId, BeforeStatusId, afterText, data = {}) =>
  save(type, { ActionId: ids.rest, StatusId, BeforeStatusId, afterText, ...data });

const addPossibility = (possible, feedback) =>
  save("character-status-possibility", { StatusId: ids.hero, ActionId: ids.rest, possible, feedback });

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", () => page.send("keypress-enter"));
  await loadInBuilder(await page.invoke("create-new-story"));
  ids = {};
  const room = Location.findByName("start");
  ids.room = room.StatusId;
  ids.night = await save("location-status", { label: "night", LocationId: room.id, description: "It is night." });
  ids.cellar = await save("location", { name: "cellar" });
  await save("location-status", { id: Location.findById(ids.cellar).StatusId, description: "A damp cellar." });
  ids.rest = await save("word", { text: "rest", type: "_0_action" });
  await save("word", { text: "calm down", type: "_0_action", CanonicalId: ids.rest });
  ids.rub = await save("word", { text: "rub", type: "_1_action" });
  const lamp = await save("thing", { name: "lamp", LocationId: room.id, visible: true, takeable: true });
  ids.lamp = Thing.findById(lamp).StatusId;
  ids.lampLit = await save("thing-status", { label: "lit", ThingId: lamp });
  const guard = await save("character", { name: "guard", LocationId: room.id, visible: true });
  ids.guard = Character.findById(guard).StatusId;
  ids.hero = story.getMainCharacter().StatusId;
  ids.heroTired = await save("character-status", { label: "tired", CharacterId: story.getMainCharacter().id });
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", await page.invoke("save-story-zip"));
  await prompt;
});

beforeEach(() => {
  for (const Entity of [...Object.values(zeroActionConsequences), CharacterStatusPossibility]) {
    for (const row of Entity.findAll()) row.destroy();
  }
  hero = story.getMainCharacter();
  hero.setLocation(Location.findByName("start"));
  hero.update({ StatusId: ids.hero });
  Location.findByName("start").update({ StatusId: ids.room });
  Thing.findByName("lamp").update({ StatusId: ids.lamp, LocationId: Location.findByName("start").id });
});

test("a consequence is enough to allow a verb, and a possibility can forbid it", async () => {
  assert.deepEqual(await play("rest"), REFUSED);
  assert.deepEqual(await play("calm down"), REFUSED);
  await add("zero-character-on-character", ids.hero, ids.hero, "You feel better.");
  assert.deepEqual(await play("rest"), ["Done.", "You feel better."]);
  assert.deepEqual(await play("calm down"), ["Done.", "You feel better."]);

  const id = await addPossibility(true, "It is quiet.");
  assert.deepEqual(await play("rest"), ["Done.", "It is quiet.", "You feel better."]);
  await save("character-status-possibility", { id, possible: false, feedback: "Not now." });
  assert.deepEqual(await play("rest"), [...REFUSED, "Not now."]);
});

test("the consequences of the location, of the inventory and of the main character all apply", async () => {
  await add("zero-character-on-character", ids.hero, ids.hero, "Hero.", { AfterStatusId: ids.heroTired });
  await add("zero-location-on-location", ids.room, ids.room, "Location.", { AfterStatusId: ids.night });
  await add("zero-thing-on-thing", ids.lamp, ids.lamp, "Lamp.", { AfterStatusId: ids.lampLit });
  await add("zero-character-on-character", ids.guard, ids.guard, "Guard.");

  Thing.findByName("lamp").setLocation(hero.getInventory());
  const printed = await play("rest");
  assert.deepEqual(printed.slice(0, 4), ["Done.", "Lamp.", "Location.", "Hero."]);
  assert.ok(printed[4].startsWith("It is night."));
  assert.equal(labelOf(Thing, "lamp"), "lit");
  assert.equal(labelOf(Location, "start"), "night");
  assert.equal(hero.getStatus().label, "tired");
});

test("things outside the inventory and other characters do not count", async () => {
  await add("zero-thing-on-thing", ids.lamp, ids.lamp, "Lamp.");
  await add("zero-character-on-character", ids.guard, ids.guard, "Guard.");
  assert.deepEqual(await play("rest"), REFUSED);
});

test("a status inherits, overrides and negates them", async () => {
  await add("zero-location-on-location", ids.room, ids.room, "Location.", { AfterStatusId: ids.room });
  Location.findByName("start").update({ StatusId: ids.night });
  // "this" is the status which inherits
  assert.ok((await play("rest")).includes("Location."));
  assert.equal(labelOf(Location, "start"), "night");

  // the target is of another type
  const own = await add("zero-location-on-character", ids.night, ids.hero, "Night.");
  const printed = await play("rest");
  assert.ok(printed.includes("Night.") && !printed.includes("Location."));

  zeroActionConsequences.ZeroLocationOnCharacter.findById(own).destroy();
  await add("zero-location-on-location", ids.night, ids.night, null, { AfterStatusId: ids.night, negated: true });
  assert.deepEqual(await play("rest"), REFUSED);
  await assert.rejects(
    add("zero-location-on-location", ids.room, ids.room, null, { AfterStatusId: ids.room, negated: true }),
    /initial status/,
  );
});

test("the new location is shown when an action moves the main character", async () => {
  await add("zero-character-on-character", ids.hero, ids.hero, "You fall.", { ToLocationId: ids.cellar });
  assert.deepEqual(await play("rest"), ["Done.", "You fall.", "A damp cellar."]);

  // also with a verb which has a name
  hero.setLocation(Location.findByName("start"));
  await play("look");
  await save("thing-on-character", {
    ActionId: ids.rub,
    ComplementStatusId: ids.lamp,
    BeforeStatusId: ids.hero,
    ToLocationId: ids.cellar,
    afterText: "The lamp takes you away.",
  });
  assert.deepEqual((await play("rub lamp")).slice(1), ["The lamp takes you away.", "A damp cellar."]);
});

test("a story which was saved without these consequences can have them", async () => {
  const zip = await JSZip.loadAsync(readStory("test.zip"));
  const [file] = zip.file(/story.json$/);
  const content = JSON.parse(await file.async("string"));
  for (const table of Object.keys(zeroActionConsequences)) delete content.db.tables[table];
  zip.file(file.name, JSON.stringify(content));
  await loadInBuilder(await zip.generateAsync({ type: "arraybuffer" }));
  const { StatusId } = story.getMainCharacter();
  const ActionId = await save("word", { text: "rest", type: "_0_action" });
  const id = await save("zero-character-on-character", { ActionId, StatusId, BeforeStatusId: StatusId });
  await loadInBuilder(await page.invoke("save-story-zip"));
  assert.equal(zeroActionConsequences.ZeroCharacterOnCharacter.findById(id).StatusId, StatusId);
});
