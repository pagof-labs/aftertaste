// What the statuses inherit from the initial one, in the game and when the story is saved
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const {
  page,
  nextMessage,
  startEngine,
  readStory,
  loadInBuilder,
  saveChanges,
  saveEntity,
  findEntity,
  findStatusId,
  play,
} = require("./helper.cjs");
const { resolveInherited, retargetThis } = require("../aftertaste/brew/engine/adb/inheritance");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { LocationXLocation } = require("../aftertaste/brew/engine/adb/entities/location-x-location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Word } = require("../aftertaste/brew/engine/adb/entities/word");
const story = require("../aftertaste/brew/engine/game/story");

const wordId = (text) => Word.findAll().find((word) => word.text === text).id;
const save = async (type, data) => (await saveEntity(type, data)).savedId;

/** The labels of the current statuses of a thing and of a location */
const labelOf = (Entity, name) => Entity.findByName(name).getStatus().label;

before(startEngine);

test("an entry replaces the inherited one with the same key, and a negated one removes it", () => {
  const own = [{ key: 1, own: true }, { key: 2, negated: true }];
  const initial = [{ key: 1 }, { key: 2 }, { key: 3 }, { key: 4, negated: true }];
  assert.deepEqual(
    resolveInherited(own, initial, ({ key }) => key),
    [
      { row: own[0], isInherited: false },
      { row: initial[2], isInherited: true },
    ],
  );
});

test("an inherited consequence applies to the status which inherits it", () => {
  assert.deepEqual(retargetThis({ BeforeStatusId: 1, AfterStatusId: 2 }, 5), { BeforeStatusId: 5, AfterStatusId: 2 });
  assert.deepEqual(retargetThis({ BeforeStatusId: 1, AfterStatusId: 1 }, 5), { BeforeStatusId: 5, AfterStatusId: null });
});

// the game ////////////////////////////////////////////////////////////////////////////////////////////////////////////

/** A room with a lamp, a stick and a wand, where everything is defined only in the initial statuses */
async function startRoom() {
  await loadInBuilder(await page.invoke("create-new-story"));
  const ids = {};
  const room = Location.findByName("start");
  ids.initial = room.StatusId;
  ids.night = await save("location-status", { label: "night", LocationId: room.id });
  ids.cellar = await save("location", { name: "cellar" });
  ids.attic = await save("location", { name: "attic" });
  ids.jump = await save("word", { text: "jump", type: "_0_action" });
  ids.rub = await save("word", { text: "rub", type: "_1_action" });
  ids.tap = await save("word", { text: "tap", type: "_2_action" });
  for (const name of ["lamp", "stick", "wand"]) {
    const thing = await save("thing", { name: name, LocationId: room.id, visible: true, takeable: true });
    ids[name] = Thing.findById(thing).StatusId;
    ids[`${name}Old`] = await save("thing-status", { label: "old", ThingId: thing });
  }
  ids.lampLit = await save("thing-status", { label: "lit", ThingId: Thing.findByName("lamp").id });

  await save("location-x-location", {
    FromStatusId: ids.initial,
    DirectionId: wordId("north"),
    ToLocationId: ids.cellar,
  });
  await save("location-status-possibility", {
    StatusId: ids.initial,
    ActionId: ids.jump,
    possible: true,
    feedback: "You jump high.",
  });
  await save("thing-on-thing", {
    ActionId: ids.rub,
    ComplementStatusId: ids.lamp,
    BeforeStatusId: ids.lamp,
    AfterStatusId: ids.lampLit,
    afterText: "It shines.",
  });
  await save("thing-thing-on-thing", {
    ActionId: ids.tap,
    PrepositionId: wordId("with"),
    ComplementStatusId: ids.lamp,
    SupplementStatusId: ids.stick,
    BeforeStatusId: ids.lamp,
    afterText: "Ding.",
  });
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", await page.invoke("save-story-zip"));
  await prompt;
  return ids;
}

const setStatus = (Entity, name, statusId) => Entity.findByName(name).update({ StatusId: statusId });

let ids;

test("inherited: exits, possibilities and actions work in the other statuses", async (t) => {
  page.on("terminal-press-enter", () => page.send("keypress-enter"));
  ids = await startRoom();
  setStatus(Location, "start", ids.night);
  setStatus(Thing, "lamp", ids.lampOld);

  assert.deepEqual(await play("jump"), ["Done.", "You jump high."]);
  assert.ok((await play("tap lamp with stick")).includes("Ding."));
  assert.ok((await play("rub lamp")).includes("It shines."));
  assert.equal(labelOf(Thing, "lamp"), "lit");
  // also if it is already in the status where the action leads
  assert.ok((await play("rub lamp")).includes("It shines."));
  assert.equal(labelOf(Thing, "lamp"), "lit");

  await play("north");
  assert.equal(story.getMainCharacter().getLocation().name, "cellar");
  story.getMainCharacter().setLocation(Location.findByName("start"));

  await t.test("but the second name must be in the exact status", async () => {
    setStatus(Thing, "stick", ids.stickOld);
    assert.ok(!(await play("tap lamp with stick")).includes("Ding."));
    setStatus(Thing, "stick", ids.stick);
  });

  await t.test("the rows of the initial status do not change", async () => {
    const [row] = await page.invoke("fetch-entities", "thing-on-thing");
    assert.equal(row.BeforeStatusId, ids.lamp);
  });
});

test("overridden: only what the status has counts, also with another target", async () => {
  setStatus(Location, "start", ids.night);
  setStatus(Thing, "lamp", ids.lampOld);
  await save("location-status-possibility", { StatusId: ids.night, ActionId: ids.jump, possible: false, feedback: "Too dark." });
  await save("location-x-location", { FromStatusId: ids.night, DirectionId: wordId("north"), ToLocationId: ids.attic });
  // the inherited one is on a thing, and this one is on a location
  await save("thing-on-location", {
    ActionId: ids.rub,
    ComplementStatusId: ids.lampOld,
    BeforeStatusId: ids.night,
    AfterStatusId: ids.night,
    afterText: "Nothing but dust.",
  });

  assert.deepEqual(await play("jump"), ["You can't do that.", "Too dark."]);
  const printed = await play("rub lamp");
  assert.ok(printed.includes("Nothing but dust."));
  assert.ok(!printed.includes("It shines."));
  assert.equal(labelOf(Thing, "lamp"), "old");
  // the other actions are still inherited
  assert.ok((await play("tap lamp with stick")).includes("Ding."));
  await play("n");
  assert.equal(story.getMainCharacter().getLocation().name, "attic");
  story.getMainCharacter().setLocation(Location.findByName("start"));

  setStatus(Location, "start", ids.initial);
  setStatus(Thing, "lamp", ids.lamp);
  assert.deepEqual(await play("jump"), ["Done.", "You jump high."]);
  assert.ok((await play("rub lamp")).includes("It shines."));
});

test("negated: the status has nothing, and the initial one does not change", async () => {
  setStatus(Location, "start", ids.night);
  setStatus(Thing, "lamp", ids.lampLit);
  const [possibility] = (await page.invoke("fetch-entities", "location-status-possibility")).filter(
    ({ StatusId }) => StatusId === ids.night,
  );
  await saveChanges(
    { action: "save", type: "location-status-possibility", data: { ...possibility, negated: true } },
    { action: "set-direction", statusId: ids.night, directionId: wordId("north"), locationId: null, verbId: null, negated: true },
    {
      action: "save",
      type: "thing-on-thing",
      data: { ActionId: ids.rub, ComplementStatusId: ids.lampLit, BeforeStatusId: ids.lampLit, negated: true },
    },
    {
      action: "save",
      type: "thing-thing-on-thing",
      data: {
        ActionId: ids.tap,
        PrepositionId: wordId("with"),
        ComplementStatusId: ids.lampLit,
        SupplementStatusId: ids.stick,
        BeforeStatusId: ids.lampLit,
        negated: true,
      },
    },
  );
  assert.deepEqual(await play("jump"), ["You can't do that."]);
  assert.deepEqual(await play("rub lamp"), ["You can't do that."]);
  assert.deepEqual(await play("tap lamp with stick"), ["You can't do that."]);
  for (const input of ["north", "go north", "fly north"]) await play(input);
  assert.equal(story.getMainCharacter().getLocation().name, "start");

  setStatus(Location, "start", ids.initial);
  setStatus(Thing, "lamp", ids.lamp);
  assert.deepEqual(await play("jump"), ["Done.", "You jump high."]);
  await play("north");
  assert.equal(story.getMainCharacter().getLocation().name, "cellar");
});

test("the possibilities of the inventory and of the main character are inherited too", async () => {
  const character = story.getMainCharacter();
  character.setLocation(Location.findByName("attic"));
  const tired = await save("character-status", { label: "tired", CharacterId: character.id });
  await save("character-status-possibility", { StatusId: character.StatusId, ActionId: ids.jump, possible: false, feedback: "Not me." });
  character.update({ StatusId: tired });
  assert.deepEqual(await play("jump"), ["You can't do that.", "Not me."]);

  await save("thing-status-possibility", { StatusId: ids.wand, ActionId: ids.jump, possible: true, feedback: "The wand lifts you." });
  setStatus(Thing, "wand", ids.wandOld);
  Thing.findByName("wand").setLocation(character.getInventory());
  assert.deepEqual(await play("jump"), ["Done.", "The wand lifts you."]);
});

test("the image of the initial status is shown, unless the status has its own or none", async () => {
  const image = (color) =>
    `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><path fill="${color}" d="M0 0H9V9H0Z"/></svg>`).toString("base64")}`;
  const TerminalBase = require("../aftertaste/brew/ui/terminal/terminal-base");
  const paths = [];
  const { getLocationStatusImage } = TerminalBase.prototype;
  const base = Object.create(TerminalBase.prototype);
  base.imgSeen = [];
  base.getLocationStatusImage = async (...args) => {
    const file = await getLocationStatusImage.apply(base, args);
    if (file) paths.push(file.path.split("/").at(-1));
    return file;
  };
  const show = async () => {
    paths.length = 0;
    await base.printLocationImage(Location.findByName("start"));
    return paths;
  };

  await saveChanges({ action: "set-image", statusId: ids.initial, dataUrl: image("red") });
  setStatus(Location, "start", ids.night);
  assert.deepEqual(await show(), ["start-initial.svg"]);
  await save("location-status", { id: ids.night, noImage: true });
  assert.deepEqual(await show(), []);
  await saveChanges({ action: "set-image", statusId: ids.night, dataUrl: image("blue") });
  assert.deepEqual(await show(), ["start-night.svg"]);
});

// saving //////////////////////////////////////////////////////////////////////////////////////////////////////////////

test("the initial status cannot negate anything", async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  const statusId = Location.findByName("start").StatusId;
  const heroStatusId = story.getMainCharacter().StatusId;
  const ActionId = wordId("examine");
  const refuse = (operation) => assert.rejects(saveChanges(operation), /initial status/);
  await refuse({ action: "save", type: "location-status", data: { id: statusId, noImage: true } });
  await refuse({ action: "save", type: "location-status-possibility", data: { StatusId: statusId, ActionId, negated: true } });
  await refuse({ action: "set-direction", statusId, directionId: wordId("north"), locationId: null, verbId: null, negated: true });
  await refuse({
    action: "save",
    type: "character-on-character",
    data: { ActionId, ComplementStatusId: heroStatusId, BeforeStatusId: heroStatusId, negated: true },
  });
});

test("the way back is kept while a status inherits the exit, and a negated exit does not touch it", async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  const start = Location.findByName("start");
  const night = await save("location-status", { label: "night", LocationId: start.id });
  const cellar = await save("location", { name: "cellar" });
  const attic = await save("location", { name: "attic" });
  const [directionId, southId] = [wordId("north"), wordId("south")];
  const set = (statusId, locationId, options = {}) =>
    saveChanges({ action: "set-direction", statusId, directionId, locationId, verbId: null, withReverse: true, ...options });
  const hasWayBack = () =>
    LocationXLocation.findAllByFromStatus(Location.findById(cellar).getStatus()).some(
      ({ DirectionId, ToLocationId }) => DirectionId === southId && ToLocationId === start.id,
    );

  await set(start.StatusId, cellar);
  assert.ok(hasWayBack());
  await set(night, null, { negated: true });
  assert.ok(hasWayBack());
  const [negation] = LocationXLocation.findAllByField("FromStatusId", night);
  assert.deepEqual([negation.negated, negation.ToLocationId, negation.VerbId], [true, null, null]);

  // night overrides it with another exit, and initial still leads there
  await set(night, attic);
  assert.equal(negation.negated, false);
  assert.ok(hasWayBack());
  // night inherits it again
  await set(night, null);
  assert.equal(LocationXLocation.findAllByField("FromStatusId", night).length, 0);
  await set(night, cellar);
  await set(start.StatusId, attic);
  assert.ok(hasWayBack());
  await set(night, null);
  assert.ok(!hasWayBack());
});

test("negations are kept in the file, and an older one has none", async () => {
  await loadInBuilder(readStory("test.zip"));
  const statusId = await findStatusId("garden", "door.opened");
  await saveChanges(
    { action: "set-direction", statusId, directionId: wordId("up"), locationId: null, verbId: null, negated: true },
    { action: "save", type: "location-status", data: { id: statusId, noImage: true } },
  );
  await loadInBuilder(await page.invoke("save-story-zip"));
  assert.ok((await findEntity("location-status", statusId)).noImage);
  const directions = await page.invoke("fetch-entities", "location-x-location");
  assert.equal(directions.filter(({ FromStatusId, negated }) => FromStatusId === statusId && negated).length, 1);

  const zip = await JSZip.loadAsync(readStory("test.zip"));
  const [file] = zip.file(/story.json$/);
  const content = JSON.parse(await file.async("string"));
  const rows = Object.values(content.db.tables.LocationXLocation.by.id);
  for (const row of rows) delete row.negated;
  zip.file(file.name, JSON.stringify(content));
  await loadInBuilder(await zip.generateAsync({ type: "arraybuffer" }));
  const status = Location.findByName("garden").getStatus();
  const exits = rows.filter(({ FromStatusId }) => FromStatusId === status.id);
  assert.ok(exits.length > 0);
  assert.equal(LocationXLocation.findAllByFromStatus(status).length, exits.length);
});

test("a deleted word does not turn a negated exit into the inherited one", async () => {
  await loadInBuilder(readStory("test.zip"));
  const statusId = await findStatusId("garden", "door.opened");
  const type = "location-x-location";
  await saveChanges({ action: "set-direction", statusId, directionId: wordId("up"), locationId: null, verbId: null, negated: true });
  const word = await save("word", { text: "useless", type: "_0_action" });
  await saveChanges({ action: "delete", type: "word", id: word });
  assert.ok((await page.invoke("fetch-entities", type)).some((row) => row.FromStatusId === statusId && row.negated));
});
