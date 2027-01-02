// The dark places, and what gives light
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  page,
  startEngine,
  loadInBuilder,
  saveEntity,
  findEntity,
  nextMessage,
  pressEnter,
  play,
  playStory,
} = require("./helper.cjs");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { ThingStatus } = require("../aftertaste/brew/engine/adb/entities/thing-status");
const { Variable } = require("../aftertaste/brew/engine/adb/entities/variable");
const { Word } = require("../aftertaste/brew/engine/adb/entities/word");
const { isDarkHere, isLightNeededBy } = require("../aftertaste/brew/engine/game/darkness");
const SaveGame = require("../aftertaste/brew/engine/game/savegames/save-game");
const story = require("../aftertaste/brew/engine/game/story");

const DARK = "It is pitch dark. You can't see anything.";
const TOO_DARK = "It's too dark to see.";
const CAVE = "A wet cave.";
const UNKNOWN = "I don't know what you're talking about.";

const save = async (type, data) => (await saveEntity(type, data)).savedId;
const thing = (name) => Thing.findByName(name);
const wordId = (text) => Word.findByText(text).id;

let hero;
let cave;
let lamp;
let lit; // the status of the lamp

/** A thing with its first status */
async function addThing(name, LocationId, data = {}, status = {}) {
  const id = await save("thing", { name, LocationId, visible: true, takeable: true, droppable: true, ...data });
  const row = await findEntity("thing", id);
  await save("thing-status", {
    id: row.StatusId,
    ThingId: id,
    label: "initial",
    description: `It is the ${name}.`,
    ...status,
  });
  return row;
}

async function addCharacter(name, LocationId, status = {}) {
  const id = await save("character", { name, LocationId, visible: true });
  const row = await findEntity("character", id);
  const texts = { brief: "", description: `It is ${name}.` };
  await save("character-status", { id: row.StatusId, CharacterId: id, label: "initial", ...texts, ...status });
  return row;
}

const setCave = (data) =>
  save("location-status", {
    id: cave.StatusId,
    LocationId: cave.id,
    label: "initial",
    description: CAVE,
    dark: true,
    ...data,
  });

/** What a verb does to the lamp */
const addLampAction = (ActionId, from, to) =>
  save("thing-on-thing", { ActionId, ComplementStatusId: from, BeforeStatusId: from, AfterStatusId: to });

/** A dark cave in the north of the start, with a key. In the start there is a lamp, which can be lit */
beforeEach(async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  [hero] = await page.invoke("fetch-entities", "character");
  cave = await findEntity("location", await save("location", { name: "cave" }));
  await setCave();
  await addThing("key", cave.id);
  lamp = await addThing("lamp", hero.LocationId);
  lit = await save("thing-status", { ThingId: lamp.id, label: "lit", description: "It shines.", light: true });
  const start = await findEntity("location", hero.LocationId);
  for (const [from, direction, to] of [
    [start, "north", cave],
    [cave, "south", start],
  ]) {
    const exit = { statusId: from.StatusId, directionId: wordId(direction), locationId: to.id, verbId: null };
    await page.invoke("save-changes", [{ action: "set-direction", ...exit }]);
  }
  await addLampAction(await save("word", { text: "ignite", type: "_1_action" }), lamp.StatusId, lit);
  await addLampAction(await save("word", { text: "extinguish", type: "_1_action" }), lit, lamp.StatusId);
});

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", pressEnter);
});

/** The answers, without the empty lines */
const ask = async (input) => (await play(input)).filter((text) => text.trim() && text !== "\u00a0");

test("a dark place has the text of the engine, or the one of the author, and no picture", async () => {
  await playStory();
  const pictures = [];
  const listener = () => pictures.push("hide");
  page.on("hide-picture", listener);
  assert.deepEqual(await ask("north"), ["You go north.", DARK]);
  assert.deepEqual(await ask("look"), [DARK]);
  page.off("hide-picture", listener);
  assert.ok(pictures.length > 0);
  // the exits work
  assert.equal((await ask("south"))[0], "You go south.");
});

test("the text of the author is filled, inherited and replaced", async () => {
  await setCave({ darkDescription: "Drops, {turns}." });
  const id = await save("location-status", { LocationId: cave.id, label: "other", description: "Other." });
  await playStory();
  assert.equal((await ask("north")).at(-1), "Drops, 1.");
  const location = Location.findByName("cave");
  location.update({ StatusId: id });
  assert.equal((await ask("look")).at(-1), "Drops, 1.");
  location.getStatus().update({ darkDescription: "Silence." });
  assert.equal((await ask("look")).at(-1), "Silence.");
  // a status can also be lit
  location.getStatus().update({ dark: false });
  assert.match((await ask("look")).join(), /^Other\.\nYou see: a key/);
});

test("in the dark only what is carried can be used, and nothing can be examined", async () => {
  await addThing("coin", hero.LocationId);
  await playStory();
  await play("take coin");
  await play("north");
  const { turns } = story;
  // the key was never seen
  assert.deepEqual(await ask("take key"), [UNKNOWN]);
  // the lamp is known and elsewhere, and the answer is the same for what is here
  for (const input of ["take lamp", "x lamp", "x coin", "x me", "x it", "take all"]) {
    assert.deepEqual(await ask(input), [TOO_DARK], input);
  }
  assert.equal(story.turns, turns);
  assert.match((await ask("i")).join(), /a coin/);
  assert.deepEqual(await ask("drop coin"), ["You drop the coin."]);
  assert.deepEqual(await ask("take coin"), [TOO_DARK]);
  assert.deepEqual(await ask("x cave"), [UNKNOWN]);
});

test("the place is described when the light changes", async () => {
  await playStory();
  await play("take lamp");
  await play("north");
  const seen = `${CAVE}\nYou see: a key.`;
  assert.deepEqual(await ask("ignite lamp"), ["You ignite the lamp.", seen]);
  // only once
  assert.deepEqual(await ask("x key"), ["You examine the key.", "It is the key."]);
  assert.deepEqual(await ask("extinguish lamp"), ["You extinguish the lamp.", DARK]);
  // what was seen is known
  assert.deepEqual(await ask("take key"), [TOO_DARK]);
  await play("ignite lamp");
  await play("south");
  assert.deepEqual(await ask("north"), ["You go north.", seen]);
  // it also lights from the ground
  assert.deepEqual(await ask("drop lamp"), ["You drop the lamp."]);
  assert.equal(isDarkHere(), false);
  await play("south");
  assert.deepEqual(await ask("north"), ["You go north.", `${CAVE}\nYou see: a key, a lamp.`]);
});

test("where a light must be", async () => {
  const glass = { container: "in" };
  const box = await addThing("box", hero.LocationId, glass, { contents: "hidden" });
  const guard = await addCharacter("guard", cave.id);
  await playStory();
  await play("north");
  const light = thing("lamp");
  light.update({ StatusId: lit });
  const boxStatus = ThingStatus.findById(box.StatusId);
  const { id: boxId } = box;
  const contents = Thing.findById(boxId).ContentsId;
  const isLitWith = (data, boxData = {}) => {
    light.update({ visible: true, ...data });
    Thing.findById(boxId).update({ visible: true, LocationId: cave.id, ...boxData });
    return !isDarkHere();
  };
  assert.equal(isLitWith({ LocationId: cave.id }), true);
  assert.equal(isLitWith({ LocationId: hero.InventoryId }), true);
  assert.equal(isLitWith({ LocationId: cave.id, visible: false }), false);
  assert.equal(isLitWith({ LocationId: hero.LocationId }), false);
  for (const [access, expected] of [
    ["hidden", false],
    ["visible", true],
    ["reachable", true],
  ]) {
    boxStatus.update({ contents: access });
    assert.equal(isLitWith({ LocationId: contents }), expected, access);
    assert.equal(isLitWith({ LocationId: contents }, { LocationId: hero.InventoryId }), expected, access);
  }
  assert.equal(isLitWith({ LocationId: contents }, { visible: false }), false);
  // carried by someone else
  const other = Character.findById(guard.id);
  assert.equal(isLitWith({ LocationId: other.InventoryId }), true);
  other.update({ visible: false });
  assert.equal(isLitWith({ LocationId: other.InventoryId }), false);
  other.update({ visible: true, LocationId: hero.LocationId });
  assert.equal(isLitWith({ LocationId: other.InventoryId }), false);
  // the main character can shine, also if it is not visible
  story.getMainCharacter().getStatus().update({ light: true });
  assert.equal(isDarkHere(), false);
});

test("a status inherits the light, unless it says something else", async () => {
  await save("thing-status", { id: lamp.StatusId, ThingId: lamp.id, label: "initial", light: true });
  const broken = await save("thing-status", { ThingId: lamp.id, label: "broken", light: false });
  const red = await save("thing-status", { ThingId: lamp.id, label: "red" });
  await playStory();
  await play("take lamp");
  await play("north");
  assert.equal(isDarkHere(), false);
  for (const [StatusId, expected] of [
    [broken, true],
    [red, false],
  ]) {
    thing("lamp").update({ StatusId });
    assert.equal(isDarkHere(), expected);
  }
});

test("a lamp which burns out: its text is read, and the place becomes dark", async () => {
  await save("time-thing-on-thing", {
    moment: "turn",
    StatusId: lit,
    BeforeStatusId: lit,
    AfterStatusId: lamp.StatusId,
    conditions: [{ type: "status-turns", operator: ">=", value: 3 }],
    afterText: "The lamp goes out.",
  });
  await playStory();
  await play("take lamp. north. ignite lamp. drop lamp");
  assert.equal(isDarkHere(), false);
  await play("wait");
  assert.deepEqual(await ask("wait"), ["Time passes.", "The lamp goes out.", DARK]);
});

/** Makes a character follow the main one */
const follow = ({ StatusId }) =>
  save("time-character-on-character", { moment: "turn", StatusId, BeforeStatusId: StatusId, movement: "follow" });

test("who arrives in the dark is not announced, unless it gives light", async () => {
  await follow(await addCharacter("guard", hero.LocationId));
  await playStory();
  assert.deepEqual(await ask("north"), ["You go north.", DARK]);
  assert.equal(Character.findByName("guard").getLocation().name, "cave");
  assert.deepEqual(await ask("x guard"), [TOO_DARK]);
});

test("a character who gives light shows the dark places where it arrives, and takes the light away", async () => {
  const firefly = await addCharacter("firefly", hero.LocationId, {
    light: true,
    presence: "a firefly",
    brief: "It glows.",
  });
  await follow(firefly);
  await playStory();
  const printed = await ask("north");
  assert.deepEqual(printed.slice(0, 3), ["You go north.", DARK, "A firefly arrives."]);
  assert.match(printed[3], /^A wet cave\.\nA firefly is here\. It glows\.\nYou see: a key\.$/);
  assert.equal(printed.length, 4);
  assert.deepEqual(await ask("take key"), ["You take the key."]);
  Character.findByName("firefly").update({ LocationId: hero.LocationId });
  // as soon as it is gone
  assert.equal(isDarkHere(), true);
});

test("who leaves with the light is seen, and then it is dark", async () => {
  const firefly = await addCharacter("firefly", cave.id, { light: true });
  const { id: startId } = Location.findByName("start");
  await save("time-character-on-character", {
    moment: "turn",
    StatusId: firefly.StatusId,
    BeforeStatusId: firefly.StatusId,
    AfterStatusId: firefly.StatusId,
    ToLocationId: startId,
    conditions: [{ type: "turns", operator: ">=", value: 2 }],
  });
  await playStory();
  assert.match((await ask("north")).at(-1), /^A wet cave/);
  assert.deepEqual(await ask("wait"), ["Time passes.", "Firefly leaves.", DARK]);
});

test("what happens in the place is read also in the dark", async () => {
  const { StatusId } = cave;
  const row = {
    moment: "turn",
    StatusId,
    BeforeStatusId: StatusId,
    AfterStatusId: StatusId,
    afterText: "Something growls.",
  };
  await save("time-location-on-location", row);
  await playStory();
  await play("north");
  assert.ok((await ask("wait")).includes("Something growls."));
});

test("a saved game remembers the light", async () => {
  await playStory();
  await play("take lamp. north. ignite lamp");
  const contents = SaveGame.saveFileContents();
  await play("extinguish lamp");
  const listener = () => contents;
  page.on("load-saved-game", listener);
  assert.match((await ask("load")).at(-1), /^A wet cave/);
  page.off("load-saved-game", listener);
});

test("an action can need the light, or the dark", async () => {
  const ActionId = await save("word", { text: "pray", type: "_0_action" });
  const { StatusId } = hero;
  const row = { ActionId, StatusId, BeforeStatusId: StatusId, AfterStatusId: StatusId };
  for (const [operator, afterText] of [
    ["is-dark", "A voice answers."],
    ["is-lit", "Nobody answers."],
  ]) {
    await save("zero-character-on-character", { ...row, afterText, conditions: [{ type: "light", operator }] });
  }
  await assert.rejects(
    save("zero-character-on-character", { ...row, conditions: [{ type: "light", operator: "is" }] }),
    /wrong conditions/,
  );
  await playStory();
  await play("take lamp");
  assert.equal((await ask("pray")).at(-1), "Nobody answers.");
  await play("north");
  assert.equal((await ask("pray")).at(-1), "A voice answers.");
  await play("ignite lamp");
  assert.equal((await ask("pray")).at(-1), "Nobody answers.");
});

const need = (operator) => [{ type: "light-need", operator }];

test("who turns on a light only where it is needed keeps it on, also far from the player", async () => {
  const guard = await addCharacter("guard", hero.LocationId);
  const { StatusId } = guard;
  const shining = await save("character-status", { CharacterId: guard.id, label: "shining", light: true });
  const add = (data) => save("time-character-on-character", { StatusId, BeforeStatusId: StatusId, ...data });
  await add({ moment: "change", AfterStatusId: shining, conditions: need("needed") });
  await add({
    moment: "change",
    BeforeStatusId: shining,
    AfterStatusId: StatusId,
    conditions: need("not-needed"),
    afterText: "The guard turns off the torch.",
  });
  // it goes to the cave, stays there for some turns and comes back
  for (const [turn, ToLocationId] of [
    [2, cave.id],
    [5, hero.LocationId],
  ]) {
    await add({ moment: "turn", ToLocationId, conditions: [{ type: "turns", operator: "=", value: turn }] });
  }
  await playStory();
  const other = Character.findByName("guard");
  const printed = [];
  for (const expected of [StatusId, shining, shining, shining, StatusId, StatusId]) {
    printed.push(...(await ask("wait")));
    assert.equal(other.StatusId, expected, `turn ${story.turns}`);
  }
  assert.equal(printed.filter((text) => text === "The guard turns off the torch.").length, 1);
});

test("who arrives in the dark and then turns on a light is announced, before the description", async () => {
  const guard = await addCharacter("guard", hero.LocationId, { presence: "a guard" });
  const { StatusId } = guard;
  const shining = await save("character-status", { CharacterId: guard.id, label: "shining", light: true });
  await follow(guard);
  await save("time-character-on-character", {
    moment: "change",
    StatusId,
    BeforeStatusId: StatusId,
    AfterStatusId: shining,
    conditions: need("needed"),
    afterText: "The guard lights a torch.",
  });
  await playStory();
  const printed = await ask("north");
  assert.deepEqual(printed.slice(0, 4), ["You go north.", DARK, "A guard arrives.", "The guard lights a torch."]);
  assert.match(printed[4], /^A wet cave\.\nA guard is here\./);
  assert.equal(printed.length, 5);
});

test("the location of what has the consequence can need a light, wherever it is", async () => {
  const box = await addThing("box", cave.id, { container: "in" }, { contents: "hidden" });
  const guard = await addCharacter("guard", cave.id);
  await playStory();
  const light = thing("lamp");
  const { id: startId } = Location.findByName("start");
  const isNeededIn = (LocationId) => {
    light.update({ LocationId });
    return isLightNeededBy(light);
  };
  assert.equal(isNeededIn(startId), false);
  assert.equal(isNeededIn(cave.id), true);
  // the lights do not count
  light.update({ StatusId: lit });
  assert.equal(isNeededIn(cave.id), true);
  assert.equal(isNeededIn(guard.InventoryId), true);
  assert.equal(isNeededIn(hero.InventoryId), false);
  // also in something closed, which someone carries
  const container = Thing.findById(box.id);
  assert.equal(isNeededIn(container.ContentsId), true);
  container.update({ LocationId: hero.InventoryId });
  assert.equal(isNeededIn(container.ContentsId), false);
  assert.equal(isLightNeededBy(Character.findById(guard.id)), true);
  assert.equal(isLightNeededBy(Location.findByName("cave")), true);
  // another status of the location
  Location.findByName("cave").getStatus().update({ dark: false });
  assert.equal(isNeededIn(guard.InventoryId), false);
  // nowhere
  assert.equal(isNeededIn(null), undefined);
});

test("an action can depend on whether its location needs a light", async () => {
  const ActionId = await save("word", { text: "rub", type: "_1_action" });
  const pray = await save("word", { text: "pray", type: "_0_action" });
  for (const [operator, afterText] of [
    ["needed", "It trembles."],
    ["not-needed", "It is still."],
  ]) {
    const conditions = need(operator);
    const onLamp = { ActionId, ComplementStatusId: lit, BeforeStatusId: lit, AfterStatusId: lit };
    await save("thing-on-thing", { ...onLamp, afterText, conditions });
  }
  const { StatusId } = cave;
  const onCave = { ActionId: pray, StatusId, BeforeStatusId: StatusId, AfterStatusId: StatusId };
  await save("zero-location-on-location", { ...onCave, afterText: "Echo.", conditions: need("needed") });
  await assert.rejects(
    save("zero-location-on-location", { ...onCave, conditions: need("is-dark") }),
    /wrong conditions/,
  );
  await playStory();
  await play("take lamp. ignite lamp");
  assert.ok((await ask("rub lamp")).includes("It is still."));
  await play("north");
  assert.equal(isDarkHere(), false);
  assert.ok((await ask("rub lamp")).includes("It trembles."));
  assert.ok((await ask("pray")).includes("Echo."));
});

/** The dark frightens the main character, until the finale */
async function addFear() {
  const { StatusId } = hero;
  const VariableId = await save("variable", { name: "fear", value: 0 });
  const row = { StatusId, VariableId };
  const add = (data) => save("time-character-on-variable", { ...row, ...data });
  const light = (operator) => [{ type: "light", operator }];
  await add({
    moment: "turn",
    operator: "+",
    value: 1,
    conditions: light("is-dark"),
    afterText: "Something breathes.",
  });
  await add({ moment: "change", operator: "=", value: 0, conditions: light("is-lit") });
  const FinaleId = await save("text-group", { name: "death", texts: [{ text: "You are eaten.", position: 0 }] });
  const isAfraid = [{ type: "variable", VariableId, operator: ">=", value: 3 }];
  await add({ moment: "change", operator: "+", value: 0, conditions: isAfraid, FinaleId });
  return () => Variable.findById(VariableId).value;
}

test("the dark is dangerous, until there is a light", async () => {
  const getFear = await addFear();
  await playStory();
  await play("take lamp");
  assert.equal(getFear(), 0);
  assert.deepEqual(await ask("north"), ["You go north.", DARK, "Something breathes."]);
  assert.equal(getFear(), 1);
  // what is refused takes no turn
  await play("x me");
  assert.equal(getFear(), 1);
  await play("wait");
  assert.equal(getFear(), 2);
  await play("ignite lamp");
  assert.equal(getFear(), 0);
  await play("wait");
  assert.equal(getFear(), 0);
});

test("the dark can end the story", async () => {
  await addFear();
  await playStory();
  await play("north. wait");
  const end = nextMessage("terminal-print", (text) => text.includes("You are eaten."));
  page.send("terminal-input", "wait");
  await end;
});

test("the values of the light are checked, and null by default", async () => {
  const id = await save("location-status", { LocationId: cave.id, label: "other" });
  assert.equal((await findEntity("location-status", id)).dark, null);
  await assert.rejects(setCave({ dark: "yes" }), /wrong value of "dark"/);
  await assert.rejects(
    save("thing-status", { id: lit, ThingId: lamp.id, label: "lit", light: 1 }),
    /wrong value of "light"/,
  );
  assert.equal((await findEntity("thing-status", lamp.StatusId)).light, null);
});

test("in Japanese", async () => {
  await page.invoke("update-story-descriptor", { locale: "japanese" });
  await playStory();
  assert.equal((await ask("北")).at(-1), "真っ暗で、何も見えません。");
  assert.deepEqual(await ask("自分を調べる"), ["暗くて見えません。"]);
});
