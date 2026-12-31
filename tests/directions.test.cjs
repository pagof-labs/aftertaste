// The feedback of the directions where the player cannot go
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { page, nextMessage, startEngine, loadInBuilder, saveChanges, saveEntity, play } = require("./helper.cjs");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { LocationXLocation } = require("../aftertaste/brew/engine/adb/entities/location-x-location");
const { Word } = require("../aftertaste/brew/engine/adb/entities/word");
const story = require("../aftertaste/brew/engine/game/story");

const CANT_GO = "You can't go in that direction.";
const wordId = (text) => Word.findByText(text).id;
const save = async (type, data) => (await saveEntity(type, data)).savedId;
const heroLocation = () => story.getMainCharacter().getLocation().name;

let ids;

/** Sets a direction of a status, as the builder does */
const set = (statusId, direction, { locationId = null, verb = null, ...options }) =>
  saveChanges({
    action: "set-direction",
    statusId,
    directionId: wordId(direction),
    locationId,
    verbId: verb && wordId(verb),
    ...options,
  });

const findRow = (statusId, direction) =>
  LocationXLocation.findAllByWhere({ FromStatusId: statusId, DirectionId: wordId(direction) })[0];

/** Saves the story and starts it */
async function start() {
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", await page.invoke("save-story-zip"));
  await prompt;
}

const enter = (label) => {
  const room = Location.findByName("start");
  room.update({ StatusId: ids[label] });
  story.getMainCharacter().setLocation(room);
};

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", () => page.send("keypress-enter"));
});

beforeEach(async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  const room = Location.findByName("start");
  ids = { initial: room.StatusId };
  ids.night = await save("location-status", { label: "night", LocationId: room.id });
  ids.cellar = await save("location", { name: "cellar" });
});

test("without an exit it replaces the message, whatever the verb is", async () => {
  await save("variable", { name: "walls", value: 4 });
  await set(ids.initial, "north", { feedback: "One of {walls} walls." });
  await start();
  for (const input of ["north", "n", "go north", "fly north"]) {
    assert.deepEqual(await play(input), ["One of 4 walls."], input);
  }
  assert.deepEqual(await play("south"), [CANT_GO]);
  assert.deepEqual(await play("fly south"), ["You can't fly in that direction."]);
  assert.equal(heroLocation(), "start");
});

test("with a verb it is for who does not use it", async () => {
  await set(ids.initial, "north", { locationId: ids.cellar, verb: "fly", feedback: "Too wide." });
  await start();
  assert.deepEqual(await play("north"), ["Too wide."]);
  assert.deepEqual(await play("go north"), ["Too wide."]);
  assert.ok(!(await play("fly north")).includes("Too wide."));
  assert.equal(heroLocation(), "cellar");
});

test("an exit which needs no verb cannot have it", async () => {
  await set(ids.initial, "north", { locationId: ids.cellar, feedback: "No." });
  await set(ids.initial, "south", { locationId: ids.cellar, verb: "go", feedback: "No." });
  assert.equal(findRow(ids.initial, "north").feedback, "");
  assert.equal(findRow(ids.initial, "south").feedback, "");
});

test("a status inherits it, and can replace it or have none", async () => {
  await set(ids.initial, "north", { feedback: "A wall." });
  await set(ids.initial, "east", { feedback: "A wall." });
  await set(ids.initial, "west", { locationId: ids.cellar });
  await set(ids.night, "east", { negated: true });
  await set(ids.night, "west", { negated: true, feedback: "The door is locked." });
  await start();
  enter("night");
  assert.deepEqual(await play("north"), ["A wall."]);
  assert.deepEqual(await play("east"), [CANT_GO]);
  assert.deepEqual(await play("west"), ["The door is locked."]);
  enter("initial");
  assert.deepEqual(await play("east"), ["A wall."]);
  await play("west");
  assert.equal(heroLocation(), "cellar");
});

test("changing only the feedback does not touch the way back", async () => {
  const exit = { locationId: ids.cellar, verb: "fly", withReverse: true };
  const cellarStatusId = Location.findById(ids.cellar).StatusId;
  await set(ids.initial, "north", exit);
  assert.ok(findRow(cellarStatusId, "south"));
  await set(cellarStatusId, "south", {});
  await set(ids.initial, "north", { ...exit, feedback: "Too wide." });
  assert.equal(findRow(cellarStatusId, "south"), undefined);
  // also in a status which had inherited the exit
  await set(ids.night, "north", { ...exit, feedback: "Too dark." });
  assert.equal(findRow(cellarStatusId, "south"), undefined);
});

test("it is deleted with the verb which the exit required, and kept without an exit", async () => {
  const climb = await save("word", { text: "climb", type: "_d_action" });
  await set(ids.initial, "north", { locationId: ids.cellar, verb: "climb", feedback: "Too steep." });
  await set(ids.initial, "south", { feedback: "A wall." });
  await saveChanges({ action: "delete", type: "word", id: climb });
  assert.equal(findRow(ids.initial, "north").feedback, "");
  assert.equal(findRow(ids.initial, "south").feedback, "A wall.");
});

test("it follows the name of a variable", async () => {
  const id = await save("variable", { name: "walls", value: 4 });
  await set(ids.initial, "north", { feedback: "{walls} walls." });
  await save("variable", { id, name: "bricks" });
  assert.equal(findRow(ids.initial, "north").feedback, "{bricks} walls.");
});
