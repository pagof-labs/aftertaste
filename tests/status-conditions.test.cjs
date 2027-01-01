// The conditions on the current status of a thing, a character or a location
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { page, nextMessage, startEngine, loadInBuilder, saveEntity, saveChanges, deleteEntity, play } = require("./helper.cjs");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { ThingOnThing } = require("../aftertaste/brew/engine/adb/entities/thing-on-thing");

const save = async (type, data) => (await saveEntity(type, data)).savedId;

let zip;
let ids;

/** A ring to rub, and a lamp, a guard and a cellar with two statuses each */
before(async () => {
  await startEngine();
  page.send("set-pauses", false);
  await loadInBuilder(await page.invoke("create-new-story"));
  ids = { start: Location.findByName("start").id };
  ids.cellar = await save("location", { name: "cellar" });
  ids.lamp = await save("thing", { name: "lamp", LocationId: ids.cellar });
  ids.guard = await save("character", { name: "guard", LocationId: ids.cellar });
  ids.ring = await save("thing", { name: "ring", LocationId: ids.start, visible: true });
  ids.lit = await save("thing-status", { label: "lit", ThingId: ids.lamp });
  ids.asleep = await save("character-status", { label: "asleep", CharacterId: ids.guard });
  ids.flooded = await save("location-status", { label: "flooded", LocationId: ids.cellar });
  ids.worn = await save("thing-status", { label: "worn", ThingId: ids.ring });
  ids.ringInitial = Thing.findById(ids.ring).StatusId;
  ids.rub = await save("word", { text: "rub", type: "_1_action" });
  zip = await page.invoke("save-story-zip");
});

beforeEach(() => loadInBuilder(zip));

const isLit = (data = {}) => ({ type: "thing-status", ThingId: ids.lamp, operator: "is", StatusId: ids.lit, ...data });

/** Saves "rub ring", which answers "Yes." only if the condition is true */
const addRub = (condition, data = {}) =>
  save("thing-on-thing", {
    ActionId: ids.rub,
    ComplementStatusId: ids.ringInitial,
    BeforeStatusId: ids.ringInitial,
    conditions: [condition],
    afterText: "Yes.",
    otherwiseText: "No.",
    ...data,
  });

/** Opens the story as it is now, as the game does: what is changed after this is a change during the game */
async function startGame() {
  const data = await page.invoke("save-story-zip");
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", data);
  await prompt;
}

const rub = async () => (await play("rub ring")).at(-1);

test("status condition: on a thing, a character and a location, wherever they are", async () => {
  for (const [type, column, Entity, id, statusId] of [
    ["thing-status", "ThingId", Thing, ids.lamp, ids.lit],
    ["character-status", "CharacterId", Character, ids.guard, ids.asleep],
    ["location-status", "LocationId", Location, ids.cellar, ids.flooded],
  ]) {
    for (const [operator, before, after] of [
      ["is", "No.", "Yes."],
      ["is-not", "Yes.", "No."],
    ]) {
      await loadInBuilder(zip);
      await addRub({ type, [column]: id, operator, StatusId: statusId });
      await startGame();
      assert.equal(await rub(), before, `${type} ${operator}`);
      Entity.findById(id).update({ StatusId: statusId });
      assert.equal(await rub(), after, `${type} ${operator}`);
    }
  }
});

test("status condition: it is checked before the action changes the status", async () => {
  const condition = isLit({ operator: "is-not" });
  await addRub(condition, { BeforeStatusId: Thing.findById(ids.lamp).StatusId, AfterStatusId: ids.lit });
  await addRub(condition, { afterText: "The ring shines." });
  await startGame();
  const printed = await play("rub ring");
  assert.ok(printed.includes("Yes.") && printed.includes("The ring shines."), printed.join());
  assert.equal(await rub(), "No.");
});

test("status condition: who inherits the consequence does not change the status of its condition", async () => {
  await addRub({ type: "thing-status", ThingId: ids.ring, operator: "is", StatusId: ids.ringInitial });
  await startGame();
  assert.equal(await rub(), "Yes.");
  Thing.findById(ids.ring).update({ StatusId: ids.worn });
  assert.equal(await rub(), "No.");
});

test("status condition: what cannot be saved", async () => {
  const id = await addRub(isLit());
  for (const wrong of [
    { operator: "in" },
    { ThingId: null },
    { ThingId: 999 },
    { StatusId: null },
    { StatusId: 999 },
    { StatusId: ids.worn }, // of the ring
  ]) {
    await assert.rejects(save("thing-on-thing", { id, conditions: [isLit(wrong)] }), JSON.stringify(wrong));
  }
  assert.deepEqual(ThingOnThing.findById(id).conditions, [isLit()]);
});

test("status condition: what it refers to cannot be deleted, unless the consequence goes too", async () => {
  const id = await addRub(isLit());
  await assert.rejects(deleteEntity("thing-status", ids.lit), /"lamp \(lit\)" is used by a consequence of "ring" \(initial\)/);
  await assert.rejects(deleteEntity("thing", ids.lamp), /"lamp" is used by a consequence of "ring" \(initial\)/);
  assert.ok(Thing.findById(ids.lamp));
  await saveChanges({ action: "delete", type: "thing-on-thing", id }, { action: "delete", type: "thing-status", id: ids.lit });

  // a condition of the ring on itself
  const own = await addRub({ type: "thing-status", ThingId: ids.ring, operator: "is", StatusId: ids.worn });
  await deleteEntity("thing", ids.ring);
  assert.ok(!ThingOnThing.findById(own));
});

test("status condition: on a status which is created together with the consequence", async () => {
  const { savedIds } = await saveChanges(
    { action: "save", type: "thing-status", data: { id: -1, label: "dim", ThingId: ids.lamp } },
    {
      action: "save",
      type: "thing-on-thing",
      data: {
        ActionId: ids.rub,
        ComplementStatusId: ids.ringInitial,
        BeforeStatusId: ids.ringInitial,
        conditions: [isLit({ StatusId: -1 })],
      },
    },
  );
  assert.deepEqual(ThingOnThing.findById(savedIds[1]).conditions, [isLit({ StatusId: savedIds[0] })]);
});
