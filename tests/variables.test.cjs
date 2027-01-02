// The variables, and the consequences which use them
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const {
  page,
  nextMessage,
  startEngine,
  loadInBuilder,
  saveChanges,
  saveEntity,
  deleteEntity,
  findEntity,
  play,
  answerNext,
} = require("./helper.cjs");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { ThingOnThing } = require("../aftertaste/brew/engine/adb/entities/thing-on-thing");
const { ThingOnLocation } = require("../aftertaste/brew/engine/adb/entities/thing-on-location");
const { ThingThingOnThing } = require("../aftertaste/brew/engine/adb/entities/thing-thing-on-thing");
const { zeroActionConsequences } = require("../aftertaste/brew/engine/adb/entities/zero-action-consequences");
const { variableConsequences } = require("../aftertaste/brew/engine/adb/entities/variable-consequences");
const { Variable } = require("../aftertaste/brew/engine/adb/entities/variable");
const { Word } = require("../aftertaste/brew/engine/adb/entities/word");
const SaveGame = require("../aftertaste/brew/engine/game/savegames/save-game");
const story = require("../aftertaste/brew/engine/game/story");
const { deltas } = require("../aftertaste/core/deltas");
const {
  findUnknownPlaceholders,
  fillPlaceholders,
  hasPlaceholder,
  renamePlaceholders,
} = require("../aftertaste/brew/engine/utils/variable-names");
const { findGaps, findWords, getWordsError, normalizeWords } = require("../aftertaste/brew/engine/utils/variable-words");
const { parseRandom, readNumber } = require("../aftertaste/brew/engine/utils/random-numbers");

const save = async (type, data) => (await saveEntity(type, data)).savedId;
const labelOf = (Entity, name) => Entity.findByName(name).getStatus().label;
const money = () => Variable.findByName("money").value;
const setMoney = (value) => Variable.findByName("money")?.update({ value });

let ids, zip;

/** The id of a variable which every story has */
const idOf = (name) => Variable.findByName(name).id;

const atLeast = (value) => [{ type: "variable", VariableId: ids.money, operator: ">=", value }];
const spend = (value) => ({ VariableId: ids.money, operator: "-", value });

/** Adds a consequence on the sword itself */
const add = (ActionId, data = {}) =>
  save("thing-on-thing", { ActionId, ComplementStatusId: ids.sword, BeforeStatusId: ids.sword, ...data });

/** Adds a consequence of an action on the sword, which changes a variable */
const addOnVariable = (ActionId, data) =>
  save("thing-on-variable", { ActionId, ComplementStatusId: ids.sword, ...data });

/** Opens in the game what the builder has */
async function open(data) {
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", data);
  await prompt;
}

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", () => page.send("keypress-enter"));
  await loadInBuilder(await page.invoke("create-new-story"));
  ids = {};
  ids.money = await save("variable", { name: "money", value: 15 });
  const room = Location.findByName("start");
  ids.room = room.StatusId;
  await save("location-status", { id: ids.room, description: "A shop. You have {money} coins, and {nothing}." });
  const sword = await save("thing", {
    name: "sword",
    LocationId: room.id,
    visible: true,
    takeable: true,
    droppable: true,
  });
  ids.sword = Thing.findById(sword).StatusId;
  await save("thing-status", { id: ids.sword, description: "It costs 10 of your {Money} coins." });
  ids.swordSold = await save("thing-status", { label: "sold", ThingId: sword, description: "Yours." });
  const purse = await save("thing", { name: "purse", LocationId: room.id, visible: true, takeable: true });
  ids.purse = Thing.findById(purse).StatusId;
  ids.buy = await save("word", { text: "buy", type: "_1_action" });
  ids.count = await save("word", { text: "count", type: "_0_action" });
  ids.swap = await save("word", { text: "swap", type: "_2_action" });
  for (const text of ["take", "examine"]) ids[text] = Word.findByText(text).id;
  ids.with = Word.findByText("with").id;
  zip = await page.invoke("save-story-zip");
  await open(zip);
});

beforeEach(() => {
  const byName = {
    ThingOnThing,
    ThingOnLocation,
    ThingThingOnThing,
    ...zeroActionConsequences,
    ...variableConsequences,
  };
  for (const Entity of Object.values(byName)) for (const row of Entity.findAll()) row.destroy();
  setMoney(15);
  const LocationId = Location.findByName("start").id;
  Thing.findByName("sword").update({ StatusId: ids.sword, LocationId, visible: true });
  Thing.findByName("purse").update({ StatusId: ids.purse, LocationId, visible: true });
});

test("a condition stops the action, and a change spends the money", async () => {
  const text = { afterText: "You have {money} left.", otherwiseText: "You only have {money}." };
  await add(ids.buy, { AfterStatusId: ids.swordSold, conditions: atLeast(10), ...text });
  await addOnVariable(ids.buy, { ...spend(10), conditions: atLeast(10), otherwiseText: text.otherwiseText });
  setMoney(9);
  assert.deepEqual(await play("buy sword"), ["You only have 9."]);
  assert.equal(money(), 9);
  assert.equal(labelOf(Thing, "sword"), "initial");

  setMoney(10);
  assert.deepEqual((await play("buy sword")).slice(1), ["You have 0 left."]);
  assert.equal(labelOf(Thing, "sword"), "sold");
});

test("without the otherwise text the engine refuses the action", async () => {
  await add(ids.buy, { conditions: atLeast(100) });
  assert.deepEqual(await play("buy sword"), ["You can't do that."]);
});

test("the conditions are all checked before the changes", async () => {
  await addOnVariable(ids.buy, { ...spend(10), conditions: atLeast(10), afterText: "Paid." });
  await addOnVariable(ids.buy, { ...spend(1), conditions: atLeast(10), afterText: "Thanks." });
  assert.deepEqual((await play("buy sword")).slice(1), ["Paid.", "Thanks."]);
  assert.equal(money(), 4);
});

test("a variable can be increased, decreased and set", async () => {
  for (const [operator, expected] of Object.entries({ "+": 22, "-": 8, "=": 7 })) {
    for (const row of variableConsequences.ThingOnVariable.findAll()) row.destroy();
    setMoney(15);
    await addOnVariable(ids.buy, { VariableId: ids.money, operator, value: 7 });
    await play("buy sword");
    assert.equal(money(), expected, operator);
  }
});

test("two conditions on the same variable make a range", async () => {
  const below = { ...atLeast(12)[0], operator: "<=" };
  await add(ids.buy, { conditions: [...atLeast(10), below], otherwiseText: "No." });
  assert.deepEqual(await play("buy sword"), ["No."]);
  for (const [value, isInRange] of [
    [9, false],
    [10, true],
    [12, true],
    [13, false],
  ]) {
    setMoney(value);
    assert.equal((await play("buy sword")).includes("No."), !isInRange, String(value));
  }
});

test("a consequence can still depend on the status set by a previous one", async () => {
  await add(ids.buy, { AfterStatusId: ids.swordSold });
  await add(ids.buy, { BeforeStatusId: ids.swordSold, afterText: "Second." });
  assert.ok((await play("buy sword")).includes("Second."));
});

test("the otherwise text is printed also if other consequences of the action happen", async () => {
  await add(ids.buy, { conditions: atLeast(100), otherwiseText: "Too expensive." });
  await add(ids.buy, { afterText: "The shopkeeper smiles." });
  assert.deepEqual((await play("buy sword")).slice(1), ["Too expensive.", "The shopkeeper smiles."]);
});

test("each group of conditions has its own otherwise text", async () => {
  const below = (value) => [{ ...atLeast(value)[0], operator: "<" }];
  const onRoom = (data) => save("zero-location-on-variable", { ActionId: ids.count, StatusId: ids.room, ...data });
  const change = { VariableId: ids.money, operator: "+", value: 10 };
  await onRoom({ ...change, conditions: below(20), afterText: "Improving.", otherwiseText: "Good enough." });
  await onRoom({ ...change, conditions: atLeast(20), afterText: "Bravo.", otherwiseText: "Muffled." });
  await onRoom({ ...change, conditions: atLeast(100), otherwiseText: "Not famous." });
  assert.deepEqual((await play("count")).slice(1), ["Muffled.", "Not famous.", "Improving."]);
  assert.equal(money(), 25);
  assert.deepEqual((await play("count")).slice(1), ["Good enough.", "Not famous.", "Bravo."]);
  assert.equal(money(), 35);
});

test("the otherwise text of a target in the wrong status is not printed when the action succeeds", async () => {
  await add(ids.buy, { BeforeStatusId: ids.swordSold, conditions: atLeast(100), otherwiseText: "No." });
  await add(ids.buy, { afterText: "The shopkeeper smiles." });
  assert.deepEqual((await play("buy sword")).slice(1), ["The shopkeeper smiles."]);
});

test("a verb with two names prints the otherwise text and what happens", async () => {
  const action = { ActionId: ids.swap, PrepositionId: ids.with, ComplementStatusId: ids.sword };
  const effects = { ...action, SupplementStatusId: ids.purse, ...spend(5) };
  await save("thing-thing-on-variable", { ...effects, conditions: atLeast(100), otherwiseText: "No." });
  await save("thing-thing-on-variable", { ...effects, afterText: "Swapped." });
  assert.deepEqual((await play("swap sword with purse")).slice(1), ["No.", "Swapped."]);
  assert.equal(money(), 10);
});

test("a target in any status can have conditions, and one in the wrong status does not refuse the action", async () => {
  Thing.findByName("sword").update({ StatusId: ids.swordSold });
  await add(ids.buy, {
    ComplementStatusId: ids.swordSold,
    anyStatus: true,
    conditions: atLeast(100),
    otherwiseText: "No.",
  });
  assert.deepEqual(await play("buy sword"), ["No."]);

  for (const row of ThingOnThing.findAll()) row.destroy();
  await add(ids.buy, { ComplementStatusId: ids.swordSold, conditions: atLeast(100), otherwiseText: "No." });
  assert.ok(!(await play("buy sword")).includes("No."));
});

test("take does not move the thing if its conditions are false", async () => {
  await add(ids.take, { conditions: atLeast(100), otherwiseText: "Pay first." });
  assert.deepEqual(await play("take sword"), ["Pay first."]);
  assert.equal(Thing.findByName("sword").getLocation().name, "start");
  assert.ok((await play("take all")).includes("Pay first."));
  assert.equal(Thing.findByName("sword").getLocation().name, "start");

  setMoney(100);
  assert.deepEqual(await play("take sword"), ["You take the sword."]);
  assert.equal(Thing.findByName("sword").LocationId, story.getMainCharacter().InventoryId);
});

test("examine always describes the thing", async () => {
  await add(ids.examine, { conditions: atLeast(100), otherwiseText: "You cannot afford it." });
  const printed = await play("examine sword");
  assert.deepEqual(printed.slice(1), ["It costs 10 of your 15 coins.", "You cannot afford it."]);
});

test("the verbs used alone, and those with two names, have conditions too", async () => {
  const effects = { conditions: atLeast(10), ...spend(10), otherwiseText: "No." };
  await save("zero-location-on-variable", { ActionId: ids.count, StatusId: ids.room, ...effects });
  assert.deepEqual(await play("count"), ["Done."]);
  assert.ok((await play("look")).some((text) => text.startsWith("A shop. You have 5 coins, and {nothing}.")));
  assert.deepEqual(await play("count"), ["No."]);

  await save("thing-thing-on-variable", {
    ActionId: ids.swap,
    PrepositionId: ids.with,
    ComplementStatusId: ids.sword,
    SupplementStatusId: ids.purse,
    ...effects,
  });
  assert.deepEqual(await play("swap sword with purse"), ["No."]);
  setMoney(10);
  assert.ok(!(await play("swap sword with purse")).includes("No."));
  assert.equal(money(), 0);
});

test("a status inherits the conditions, and can negate the action", async () => {
  await add(ids.buy, { conditions: atLeast(100), otherwiseText: "No." });
  Thing.findByName("sword").update({ StatusId: ids.swordSold });
  assert.deepEqual(await play("buy sword"), ["No."]);
  await add(ids.buy, { ComplementStatusId: ids.swordSold, BeforeStatusId: ids.swordSold, negated: true });
  assert.deepEqual(await play("buy sword"), ["You can't do that."]);
});

test("the values are in the saved games, and restart brings them back", async () => {
  setMoney(3);
  const saved = JSON.parse(SaveGame.saveFileContents());
  setMoney(4);
  SaveGame.loadFromFile(JSON.stringify(saved));
  assert.equal(money(), 3);

  answerNext(true);
  await play("restart");
  assert.equal(money(), 15);
  // saved before the story had variables
  delete saved.deltas.Variable;
  SaveGame.loadFromFile(JSON.stringify(saved));
  assert.equal(money(), 15);
});

test("only the names of the variables are replaced in a text", () => {
  const variables = [
    { name: "gold_2", value: -3 },
    { name: "お金", value: 7 },
  ];
  assert.equal(fillPlaceholders("{GOLD_2} {お金} { gold_2 } {x} {}", variables), "-3 7 { gold_2 } {x} {}");
  assert.equal(fillPlaceholders(null, variables), null);
});

// from here on the story is open in the builder

test("variables: the pages of the texts have the values", async () => {
  await loadInBuilder(zip);
  await save("text-group", {
    id: story.introId,
    name: "intro",
    texts: [{ text: "You start with {money}.", position: 0 }],
  });
  const printed = [];
  const listener = (text) => printed.push(text);
  page.on("terminal-print", listener);
  await open(await page.invoke("save-story-zip"));
  page.off("terminal-print", listener);
  assert.ok(printed.includes("You start with 15."));
  assert.ok((await play("memory 1")).some((text) => text.includes("You start with 15.")));
});

test("variables: what cannot be saved", async () => {
  await loadInBuilder(zip);
  for (const name of ["", " ", "two words", "{x}", "MONEY"]) await assert.rejects(save("variable", { name }), name);
  await assert.rejects(save("variable", { name: "half", value: 0.5 }), /whole number/);
  const [rule] = atLeast(1);
  for (const wrong of [{ operator: "~" }, { value: "1" }, { VariableId: 999 }, { type: "magic" }]) {
    await assert.rejects(add(ids.buy, { conditions: [{ ...rule, ...wrong }] }), JSON.stringify(wrong));
  }
  for (const wrong of [{ operator: "~" }, { value: null }, { VariableId: 999 }, { VariableId: null }]) {
    await assert.rejects(addOnVariable(ids.buy, { ...spend(1), ...wrong }), JSON.stringify(wrong));
  }
  assert.equal(ThingOnThing.findAll().length, 0);
  assert.equal(variableConsequences.ThingOnVariable.findAll().length, 0);
});

test("variables: renaming changes the texts, and undo brings them back", async () => {
  await loadInBuilder(zip);
  const id = await add(ids.buy, { conditions: atLeast(1), otherwiseText: "{money}!" });
  await save("variable", { id: ids.money, name: "coins" });
  assert.equal((await findEntity("thing-status", ids.sword)).description, "It costs 10 of your {coins} coins.");
  assert.equal((await findEntity("thing-on-thing", id)).otherwiseText, "{coins}!");
  await page.invoke("undo");
  assert.equal((await findEntity("variable", ids.money)).name, "money");
  assert.equal((await findEntity("thing-on-thing", id)).otherwiseText, "{money}!");
});

test("variables: one which is used cannot be deleted", async () => {
  await loadInBuilder(zip);
  const change = await addOnVariable(ids.buy, spend(1));
  await assert.rejects(deleteEntity("variable", ids.money), /used by a consequence of "sword"/);
  await deleteEntity("thing-on-variable", change);
  const id = await add(ids.buy, { conditions: atLeast(1) });
  await assert.rejects(deleteEntity("variable", ids.money), /used by a consequence of "sword" \(initial\)/);
  await save("thing-on-thing", { id, conditions: [] });
  assert.equal((await findEntity("thing-on-thing", id)).conditions, null);
  await deleteEntity("variable", ids.money);
  assert.equal(await findEntity("variable", ids.money), null);
});

test("variables: a new one can be saved together with the consequence which uses it", async () => {
  await loadInBuilder(zip);
  const conditions = [{ type: "variable", VariableId: -1, operator: "<", value: 3 }];
  const change = { VariableId: -1, operator: "+", value: 1, conditions };
  const data = { ActionId: ids.buy, ComplementStatusId: ids.sword, ...change };
  const { savedIds } = await saveChanges(
    { action: "save", type: "variable", data: { id: -1, name: "points" } },
    { action: "save", type: "thing-on-variable", data },
  );
  assert.equal((await findEntity("variable", savedIds[0])).value, 0);
  const saved = await findEntity("thing-on-variable", savedIds[1]);
  assert.deepEqual([saved.VariableId, saved.conditions[0].VariableId], [savedIds[0], savedIds[0]]);
});

test("variables: a story without them can be opened, and one with unknown conditions is refused", async () => {
  await loadInBuilder(zip);
  const id = await add(ids.buy, { conditions: atLeast(1) });
  const change = async (edit) => {
    const files = await JSZip.loadAsync(await page.invoke("save-story-zip"));
    const [file] = files.file(/story.json$/);
    const content = JSON.parse(await file.async("string"));
    edit(content.db.tables);
    files.file(file.name, JSON.stringify(content));
    return files.generateAsync({ type: "arraybuffer" });
  };
  const older = await change((tables) => {
    delete tables.Variable;
    for (const table of Object.keys(variableConsequences)) delete tables[table];
    for (const field of ["conditions", "otherwiseText"]) delete tables.ThingOnThing.by.id[id][field];
  });
  const newer = await change((tables) => (tables.ThingOnThing.by.id[id].conditions[0].type = "magic"));
  await assert.rejects(loadInBuilder(newer), /"magic" is not a condition/);
  await loadInBuilder(older);
  assert.deepEqual(Variable.findAll().map(({ name }) => name), ["score", "max_score"]);
  await save("variable", { name: "money" });
});

/** The status lines which are sent while something is done */
async function watchStatusLine(action) {
  const sent = [];
  const listener = (statusLine) => sent.push(statusLine);
  page.on("terminal-status-line", listener);
  await action();
  page.off("terminal-status-line", listener);
  return sent;
}

const setStatusLine = (statusLine) => page.invoke("update-story-descriptor", { statusLine });

test("status line: it has the current values at each prompt, and is not in the answers", async () => {
  await loadInBuilder(zip);
  await addOnVariable(ids.buy, { ...spend(10), afterText: "Paid." });
  assert.deepEqual((await watchStatusLine(async () => open(await page.invoke("save-story-zip")))).at(-1), null);

  await loadInBuilder(await page.invoke("save-story-zip"));
  await setStatusLine({ left: "Coins: {Money}", right: "{nothing} <b>" });
  const sent = await watchStatusLine(async () => open(await page.invoke("save-story-zip")));
  // not during the intro
  assert.deepEqual(sent, [null, { left: "Coins: 15", right: "{nothing} <b>" }]);

  page.send("watch-game", true);
  const result = nextMessage("command-result");
  let printed;
  const after = await watchStatusLine(async () => (printed = await play("buy sword")));
  assert.deepEqual(after.at(-1), { left: "Coins: 5", right: "{nothing} <b>" });
  assert.ok(!printed.some((text) => text.includes("Coins")));
  assert.ok(!(await result)[0].answer.includes("Coins"));
  page.send("watch-game", false);

  const saved = SaveGame.saveFileContents();
  answerNext(true);
  assert.equal((await watchStatusLine(() => play("restart"))).at(-1).left, "Coins: 15");
  SaveGame.loadFromFile(saved);
  assert.equal((await watchStatusLine(() => play("inventory"))).at(-1).left, "Coins: 5");
});

test("status line: it has the last values before the pages of a transition and of a finale", async () => {
  for (const [relation, name] of [
    ["TransitionId", "a rest"],
    ["FinaleId", "the end"],
  ]) {
    await loadInBuilder(zip);
    await setStatusLine({ center: "{money}" });
    const group = await save("text-group", { name, texts: [{ text: "The page.", position: 0 }] });
    await addOnVariable(ids.buy, { ...spend(10), [relation]: group });
    await open(await page.invoke("save-story-zip"));
    const events = [];
    const onLine = (statusLine) => events.push(statusLine?.center ?? null);
    const onPrint = (text) => text === "The page." && events.push(text);
    page.on("terminal-status-line", onLine);
    page.on("terminal-print", onPrint);
    const end =
      relation === "FinaleId" ? nextMessage("terminal-status-line", (line) => line === null) : nextMessage("terminal-open-input");
    page.send("terminal-input", "buy sword");
    await end;
    page.off("terminal-status-line", onLine);
    page.off("terminal-print", onPrint);
    assert.deepEqual(events, ["5", "The page.", relation === "FinaleId" ? null : "5"], name);
  }
  await loadInBuilder(zip); // the finale closed the story
});

test("status line: it is in the zip, and wrong values are ignored", async () => {
  await loadInBuilder(zip);
  await setStatusLine({ right: " R ", left: "L", center: "  ", other: "x" });
  const data = await page.invoke("save-story-zip");
  assert.deepEqual((await loadInBuilder(data)).story.statusLine, { left: "L", right: "R" });
  for (const [statusLine, expected] of [
    [undefined, {}],
    [null, {}],
    ["wrong", {}],
    [{ left: 1, center: "C", right: null }, { center: "C" }],
  ]) {
    const files = await JSZip.loadAsync(data);
    const [file] = files.file(/story.json$/);
    files.file(file.name, JSON.stringify({ ...JSON.parse(await file.async("string")), statusLine }));
    const { story: loaded } = await loadInBuilder(await files.generateAsync({ type: "arraybuffer" }));
    assert.deepEqual(loaded.statusLine, expected);
  }
});

test("status line: it follows the names of the variables, and undo", async () => {
  await loadInBuilder(zip);
  await setStatusLine({ left: "{money}", right: "{other}" });
  const renamed = await saveEntity("variable", { id: ids.money, name: "coins" });
  assert.deepEqual(renamed.story.statusLine, { left: "{coins}", right: "{other}" });
  assert.equal((await saveEntity("variable", { id: ids.money, value: 3 })).story, undefined);
  await page.invoke("undo");
  assert.deepEqual((await page.invoke("undo")).story.statusLine, { left: "{money}", right: "{other}" });
  assert.deepEqual((await page.invoke("undo")).story.statusLine, {});
  assert.deepEqual((await page.invoke("redo")).story.statusLine, { left: "{money}", right: "{other}" });
});

/** Opens in the game a story with a second room, to the north, after changing it in the builder */
async function openTwoRooms(change = async () => {}) {
  await loadInBuilder(zip);
  const cellar = await save("location", { name: "cellar" });
  const cellarStatus = Location.findById(cellar).StatusId;
  const start = Location.findByName("start").id;
  const go = (from, direction, ToLocationId) =>
    saveChanges({ action: "set-direction", statusId: from, directionId: Word.findByText(direction).id, locationId: ToLocationId });
  await go(ids.room, "north", cellar);
  await go(cellarStatus, "south", start);
  await change({ cellar, cellarStatus, start });
  await open(await page.invoke("save-story-zip"));
  return { cellar, cellarStatus, start };
}

test("automatic variables: the texts and the status line have the location and the turns", async () => {
  await openTwoRooms(async ({ cellarStatus }) => {
    await save("location-status", { id: cellarStatus, description: "You are in {location} after {Turns}." });
    await setStatusLine({ left: "{location}", right: "{turns}" });
    await add(ids.buy, { afterText: "{turns} in {location}." });
  });
  assert.ok((await play("buy sword")).includes("1 in start."));
  for (const input of ["look", "inventory", "buy purse", "nonsense"]) await play(input);
  assert.equal(story.turns, 1);
  const sent = await watchStatusLine(async () => {
    assert.ok((await play("north")).includes("You are in cellar after 2."));
  });
  assert.deepEqual(sent.at(-1), { left: "cellar", right: "2" });

  const saved = SaveGame.saveFileContents();
  answerNext(true);
  assert.deepEqual((await watchStatusLine(() => play("restart"))).at(-1), { left: "start", right: "0" });
  SaveGame.loadFromFile(saved);
  assert.deepEqual((await watchStatusLine(() => play("inventory"))).at(-1), { left: "cellar", right: "2" });
});

test("automatic variables: the turns alone do not describe the location again", async () => {
  await openTwoRooms(async () => {
    await save("location-status", { id: ids.room, description: "Turn {turns}, with {money}." });
    const effects = { BeforeStatusId: ids.room, AfterStatusId: ids.room };
    await save("thing-on-location", { ActionId: ids.buy, ComplementStatusId: ids.sword, ...effects });
  });
  const isDescribed = async () => (await play("buy sword")).some((text) => text.startsWith("Turn "));
  assert.equal(await isDescribed(), false);
  setMoney(1);
  assert.equal(await isDescribed(), true);
  assert.equal(await isDescribed(), false);
});

test("automatic variables: the conditions read them before the command", async () => {
  await openTwoRooms(async ({ cellar }) => {
    const onRoom = { StatusId: ids.room, ActionId: ids.count, BeforeStatusId: ids.room, AfterStatusId: ids.room };
    const texts = (name) => ({ afterText: `${name}: yes`, otherwiseText: `${name}: no` });
    const when = (condition, name) =>
      save("zero-location-on-location", { ...onRoom, conditions: [condition], ...texts(name) });
    await when({ type: "turns", operator: "<", value: 1 }, "first");
    await when({ type: "location", operator: "=", LocationId: cellar }, "in cellar");
    await when({ type: "location", operator: "!=", LocationId: cellar }, "not in cellar");
  });
  const answers = async () => (await play("count")).filter((text) => /: (yes|no)$/.test(text)).sort();
  assert.deepEqual(await answers(), ["first: yes", "in cellar: no", "not in cellar: yes"]);
  assert.deepEqual(await answers(), ["first: no", "in cellar: no", "not in cellar: yes"]);
});

test("automatic variables: their names cannot be used, but an older story keeps its own", async () => {
  await loadInBuilder(zip);
  for (const name of ["turns", "Location", "chance"]) {
    await assert.rejects(save("variable", { name }), /automatic/);
    await assert.rejects(save("variable", { id: ids.money, name }), /automatic/);
  }
  const { id } = Variable.create({ name: "turns", value: 70 });
  await save("variable", { id, name: "turns", value: 77 });
  await save("location-status", { id: ids.room, description: "Turn {turns}." });
  await open(await page.invoke("save-story-zip"));
  assert.ok((await play("look")).some((text) => text.startsWith("Turn 77.")));
});

test("automatic variables: wrong conditions are refused, and a location which one needs cannot be deleted", async () => {
  await loadInBuilder(zip);
  const LocationId = await save("location", { name: "cellar" });
  for (const wrong of [
    { type: "turns", operator: ">=", value: null },
    { type: "location", operator: ">=", LocationId },
    { type: "location", operator: "=", LocationId: 999 },
  ]) {
    await assert.rejects(add(ids.buy, { conditions: [wrong] }), JSON.stringify(wrong));
  }
  await add(ids.buy, { conditions: [{ type: "location", operator: "=", LocationId }] });
  await assert.rejects(deleteEntity("location", LocationId), /"cellar" is used by a consequence of "sword"/);
});

/** Replaces Math.random with these values, which start again after the last one */
function mockRandom(context, ...values) {
  // otherwise the end of the test would only bring back the previous values
  context.mock.restoreAll();
  let count = 0;
  context.mock.method(Math, "random", () => values[count++ % values.length]);
}
const LOWEST = 0;
const HIGHEST = 0.999999;

test("random numbers: how they are written, and their ends", (t) => {
  assert.deepEqual(parseRandom("random(6)"), { min: 1, max: 6 });
  assert.deepEqual(parseRandom(" Random ( -3 ,3 ) "), { min: -3, max: 3 });
  for (const wrong of ["random()", "random(0)", "random(6, 1)", "random(1.5)", "random(1, 2, 3)", "random", "6", 6, null]) {
    assert.equal(parseRandom(wrong), null, String(wrong));
  }
  assert.equal(parseRandom("random(1, 99999999999999999999)"), null);
  mockRandom(t, LOWEST, HIGHEST);
  assert.deepEqual([readNumber("random(-3, 3)"), readNumber("random(-3, 3)"), readNumber(7)], [-3, 3, 7]);
});

test("random numbers: each one in a text is a new roll, and the wrong ones stay", (t) => {
  mockRandom(t, LOWEST, HIGHEST);
  const text = "{random(6)} {RANDOM(10, 20)} {random(6, 1)} {random}";
  assert.equal(fillPlaceholders(text, []), "1 20 {random(6, 1)} {random}");
  assert.equal(fillPlaceholders("{random(6)} {x}", [{ name: "x", value: 2 }], { keepRandom: true }), "{random(6)} 2");
  assert.deepEqual(findUnknownPlaceholders(text, []), ["random(6, 1)", "random"]);
  assert.equal(hasPlaceholder("{random(6)} {X}", "x"), true);
  assert.equal(hasPlaceholder("{random(6)}", "x"), false);
});

test("random numbers: they are in the conditions, in the changes and in the texts", async (t) => {
  await openTwoRooms(async () => {
    const conditions = [{ type: "random", random: "random(6)", operator: "=", value: 6 }];
    await addOnVariable(ids.buy, { VariableId: ids.money, operator: "=", value: "random(10, 20)" });
    await add(ids.buy, { conditions, afterText: "Six!", otherwiseText: "Not a six." });
    await add(ids.buy, { conditions: [{ ...atLeast(0)[0], value: "random(15, 16)" }], afterText: "Rich {random(3)}." });
  });
  mockRandom(t, HIGHEST);
  assert.deepEqual((await play("buy sword")).slice(1), ["Six!"]);
  assert.equal(money(), 20);
  setMoney(15);
  mockRandom(t, LOWEST);
  assert.deepEqual((await play("buy sword")).slice(1), ["Not a six.", "Rich 1."]);
  assert.equal(money(), 10);
});

test("random numbers: the wrong ones cannot be saved", async () => {
  await loadInBuilder(zip);
  for (const value of ["random(6, 1)", "random(0)", "6", "money"]) {
    await assert.rejects(addOnVariable(ids.buy, { ...spend(1), value }), value);
    await assert.rejects(add(ids.buy, { conditions: [{ ...atLeast(1)[0], value }] }), value);
    const conditions = [{ type: "random", random: value, operator: "=", value: 1 }];
    await assert.rejects(add(ids.buy, { conditions }), value);
  }
});

test("random numbers: alone, they do not describe the location again", async () => {
  await openTwoRooms(async () => {
    await save("location-status", { id: ids.room, description: "Rolls {random(1000000)} {chance}, with {money}." });
    const effects = { BeforeStatusId: ids.room, AfterStatusId: ids.room };
    await save("thing-on-location", { ActionId: ids.buy, ComplementStatusId: ids.sword, ...effects });
  });
  const isDescribed = async () => (await play("buy sword")).some((text) => text.startsWith("Rolls "));
  assert.equal(await isDescribed(), false);
  setMoney(1);
  assert.equal(await isDescribed(), true);
  assert.equal(await isDescribed(), false);
});

test("automatic variables: the chance is the same for the whole command, and changes with the next one", async () => {
  await openTwoRooms(async () => {
    const when = (operator, afterText) =>
      add(ids.buy, { conditions: [{ type: "chance", operator, value: 30 }], afterText });
    await when("<=", "low {chance}");
    await when(">", "high {chance}");
    await setStatusLine({ left: "{chance}" });
  });
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    let texts;
    const sent = await watchStatusLine(async () => (texts = (await play("buy sword")).slice(1)));
    const { chance } = story;
    assert.ok(chance >= 1 && chance <= 60);
    assert.deepEqual(texts, [`${chance <= 30 ? "low" : "high"} ${chance}`]);
    assert.deepEqual(sent.at(-1), { left: String(chance) });
    seen.add(chance);
  }
  assert.ok(seen.size > 1);
});

test("score: the command prints the score, the maximum and the turns", async () => {
  await openTwoRooms();
  assert.deepEqual(await play("score"), ["This story has no score."]);
  await openTwoRooms(() => save("variable", { id: idOf("score"), value: 25 }));
  assert.deepEqual(await play("score"), ["Your score is 25, in 0 turns."]);
  await openTwoRooms(async () => {
    await save("variable", { id: idOf("score"), value: 25 });
    await save("variable", { id: idOf("max_score"), value: 100 });
  });
  await play("north");
  assert.deepEqual(await play("score"), ["Your score is 25 out of 100, in 1 turn."]);
  assert.equal(story.turns, 1);

  // it is 0, but a consequence changes it
  await openTwoRooms(() => addOnVariable(ids.buy, { VariableId: idOf("score"), operator: "+", value: 5 }));
  assert.deepEqual(await play("score"), ["Your score is 0, in 0 turns."]);
  await play("buy sword");
  assert.deepEqual(await play("score"), ["Your score is 5, in 1 turn."]);
});

test("score: every story has its variables, which cannot be renamed or deleted", async () => {
  await loadInBuilder(zip);
  const { id } = Variable.findByName("score");
  for (const name of ["points", "Score"]) await assert.rejects(save("variable", { id, name }), /cannot be renamed/);
  await assert.rejects(deleteEntity("variable", id), /cannot be deleted/);
  await assert.rejects(save("variable", { name: "Max_Score" }), /already exists/);
  const words = [range(null, null, "beginner")];
  await save("variable", { id, name: "score", value: 7, words, builder_notes: "x" });

  // an older story has none, or only one, also with other capital letters
  const data = await page.invoke("save-story-zip");
  const openWith = async (edit) => {
    const files = await JSZip.loadAsync(data);
    const [file] = files.file(/story.json$/);
    const content = JSON.parse(await file.async("string"));
    edit(content.db.tables.Variable.by.id);
    files.file(file.name, JSON.stringify(content));
    await loadInBuilder(await files.generateAsync({ type: "arraybuffer" }));
    return Variable.findAll().map(({ name, value }) => [name, value]);
  };
  assert.deepEqual(await openWith(() => {}), [["score", 7], ["max_score", 0], ["money", 15]]);
  assert.deepEqual(await openWith((rows) => (rows[id].name = "SCORE")), [["SCORE", 7], ["max_score", 0], ["money", 15]]);
  deltas.clear();
  const added = await openWith((rows) => {
    for (const row of Object.values(rows)) if (row.name !== "money") delete rows[row.id];
  });
  assert.deepEqual(added, [["money", 15], ["score", 0], ["max_score", 0]]);
  // it is not a change of the game
  assert.deepEqual(deltas.deltas, {});
});

test("score: the command in Japanese", async () => {
  await loadInBuilder(zip);
  await page.invoke("update-story-descriptor", { locale: "japanese" });
  await save("variable", { id: idOf("score"), value: 5 });
  await open(await page.invoke("save-story-zip"));
  assert.deepEqual(await play("得点"), ["スコア：5（ターン：0）"]);
});

test("score: an older story gets the command with the variable, unless it uses the word", async () => {
  const removeWord = async () => {
    await loadInBuilder(zip);
    Word.findByText("score").destroy();
  };
  await removeWord();
  const { changed } = await saveEntity("variable", { id: idOf("max_score"), value: 10 });
  assert.equal(Word.findByText("score").type, "command");
  assert.deepEqual(changed.find(({ type }) => type === "word").rows.map(({ text }) => text), ["score"]);

  await removeWord();
  await addOnVariable(ids.buy, { VariableId: idOf("score"), operator: "+", value: 1 });
  assert.equal(Word.findByText("score").type, "command");

  await removeWord();
  await save("word", { text: "score", type: "_1_action" });
  await save("variable", { id: idOf("score"), value: 1 });
  assert.deepEqual(Word.findAllByWhere({ text: "score" }).map(({ type }) => type), ["_1_action"]);
});

const range = (from, to, text) => ({ from, to, text });
const WEALTH = [range(null, 9, "poor"), range(10, 20, "rich")];

test("words: the ranges, their ends and what is between them", () => {
  const words = normalizeWords([range(8, null, "high"), range(-5, 2, " low "), range(null, -6, "none"), range(3, 3, "three")]);
  assert.deepEqual(
    words.map(({ text }) => text),
    ["none", "low", "three", "high"],
  );
  const found = [-100, -6, -5, 2, 3, 4, 7, 8, 999].map((value) => findWords(words, value));
  assert.deepEqual(found, ["none", "none", "low", "low", "three", undefined, undefined, "high", "high"]);
  assert.deepEqual(findGaps(words), [{ from: 4, to: 7 }]);
  assert.deepEqual(findGaps(null), []);
  assert.equal(findWords(undefined, 1), undefined);
  assert.equal(normalizeWords([]), null);
});

test("words: the wrong ones", () => {
  for (const right of [null, undefined, [], WEALTH, [range(null, null, "x")]]) assert.equal(getWordsError(right), "");
  for (const [wrong, error] of [
    ["x", /must be a list/],
    [[null], /whole numbers/],
    [[range(0.5, 1, "x")], /whole numbers/],
    [[range(0, "1", "x")], /whole numbers/],
    [[{ text: "x" }], /whole numbers/],
    [[range(2, 1, "x")], /2 to 1 ends before/],
    [[range(1, 2, " ")], /1 to 2 has no words/],
    [[range(1, 2, 3)], /has no words/],
    [[range(1, 2, "{x}")], /braces/],
    [[range(5, 9, "x"), range(1, 5, "y")], /overlap: 1 to 5, and 5 to 9/],
    [[range(null, 1, "x"), range(null, 5, "y")], /overlap/],
    [[range(1, null, "x"), range(5, 6, "y")], /overlap: from 1, and 5 to 6/],
  ]) {
    assert.match(getWordsError(wrong), error);
  }
});

test("words: only the names with :word show them", () => {
  const variables = [
    { name: "money", value: 15, words: WEALTH },
    { name: "debt", value: 30, words: WEALTH },
    { name: "turns", value: 2 },
  ];
  const text = "{money} {Money:WORD} {debt:word} {turns:word} {x:word} {money:other} {random(6):word}";
  assert.equal(fillPlaceholders(text, variables), "15 rich 30 2 {x:word} {money:other} {random(6):word}");
  assert.deepEqual(findUnknownPlaceholders(text, variables), ["x"]);
  assert.equal(hasPlaceholder("{money:word}", "Money"), true);
  assert.equal(renamePlaceholders("{money:word} {money} {random(6)}", "money", "coins"), "{coins:word} {coins} {random(6)}");
});

test("words: the game shows them in the texts and in the status line", async () => {
  await loadInBuilder(zip);
  await save("variable", { id: ids.money, words: WEALTH });
  await setStatusLine({ left: "{money:word}" });
  await save("location-status", { id: ids.room, description: "You look {money:word}." });
  await addOnVariable(ids.buy, { ...spend(1), afterText: "{money}: {money:word}." });
  const effects = { BeforeStatusId: ids.room, AfterStatusId: ids.room };
  await save("thing-on-location", { ActionId: ids.buy, ComplementStatusId: ids.sword, ...effects });
  await open(await page.invoke("save-story-zip"));

  // the location is described again only when its words change
  setMoney(12);
  for (const [answer, description, line] of [
    ["11: rich.", null, "rich"],
    ["10: rich.", null, "rich"],
    ["9: poor.", "You look poor.", "poor"],
    ["8: poor.", null, "poor"],
  ]) {
    let printed;
    const sent = await watchStatusLine(async () => (printed = await play("buy sword")));
    assert.ok(printed.includes(answer), answer);
    const described = printed.find((text) => text.startsWith("You look"));
    assert.equal(described?.split("\n")[0] ?? null, description, answer);
    assert.equal(sent.at(-1).left, line);
  }
  setMoney(21);
  assert.ok((await play("look")).some((text) => text.startsWith("You look 21.")));
});

test("words: they are saved in order, in the zip and in the steps of undo", async () => {
  await loadInBuilder(zip);
  await save("variable", { id: ids.money, words: WEALTH.toReversed() });
  const words = async () => (await findEntity("variable", ids.money)).words ?? null;
  assert.deepEqual(await words(), WEALTH);
  await assert.rejects(save("variable", { id: ids.money, words: [range(2, 1, "x")] }), /ends before/);
  await save("variable", { id: ids.money, value: 3 });
  assert.deepEqual(await words(), WEALTH);

  const data = await page.invoke("save-story-zip");
  await save("variable", { id: ids.money, words: [] });
  assert.equal(await words(), null);
  await page.invoke("undo");
  assert.deepEqual(await words(), WEALTH);

  await loadInBuilder(data);
  assert.deepEqual(await words(), WEALTH);
  const files = await JSZip.loadAsync(data);
  const [file] = files.file(/story.json$/);
  const content = JSON.parse(await file.async("string"));
  content.db.tables.Variable.by.id[ids.money].words = "wrong";
  files.file(file.name, JSON.stringify(content));
  await assert.rejects(loadInBuilder(await files.generateAsync({ type: "arraybuffer" })), /"money": .*must be a list/);
  assert.deepEqual(await words(), WEALTH);
});

test("automatic words: the texts show them, and the location is described again when those of the turns change", async () => {
  await openTwoRooms(async () => {
    const setWords = (name, words) => saveChanges({ action: "set-automatic-words", name, words });
    await setWords("turns", [range(2, null, "evening"), range(0, 1, "morning")]);
    await setWords("chance", [range(null, null, "rain")]);
    await setStatusLine({ left: "{turns:word}" });
    await save("location-status", { id: ids.room, description: "{turns:word}, {turns}, {chance:word}, {location:word}." });
    await addOnVariable(ids.buy, spend(1));
    await save("thing-on-location", {
      ActionId: ids.buy,
      ComplementStatusId: ids.sword,
      BeforeStatusId: ids.room,
      AfterStatusId: ids.room,
    });
  });
  for (const [description, line] of [
    [null, "morning"],
    ["evening, 2, rain, start.", "evening"],
    [null, "evening"],
  ]) {
    let printed;
    const sent = await watchStatusLine(async () => (printed = await play("buy sword")));
    assert.equal(printed.find((text) => text.includes("rain"))?.split("\n")[0] ?? null, description);
    assert.equal(sent.at(-1).left, line);
  }
});

test("automatic words: they are in the zip and in the steps of undo, and wrong ones are refused", async () => {
  await loadInBuilder(zip);
  const set = (name, words) => saveChanges({ action: "set-automatic-words", name, words });
  const { story: changed } = await set("turns", WEALTH.toReversed());
  assert.deepEqual(changed.automaticWords, { turns: WEALTH });
  await assert.rejects(set("turns", [range(2, 1, "x")]), /ends before/);
  await assert.rejects(set("location", WEALTH), /cannot have words/);
  const data = await page.invoke("save-story-zip");
  assert.deepEqual((await set("turns", null)).story.automaticWords, {});
  assert.deepEqual((await page.invoke("undo")).story.automaticWords, { turns: WEALTH });
  assert.deepEqual((await page.invoke("undo")).story.automaticWords, {});
  assert.deepEqual((await loadInBuilder(data)).story.automaticWords, { turns: WEALTH });

  const files = await JSZip.loadAsync(data);
  const [file] = files.file(/story.json$/);
  const content = JSON.parse(await file.async("string"));
  content.automaticWords = { turns: "wrong", chance: WEALTH, other: WEALTH };
  files.file(file.name, JSON.stringify(content));
  const loaded = await loadInBuilder(await files.generateAsync({ type: "arraybuffer" }));
  assert.deepEqual(loaded.story.automaticWords, { chance: WEALTH });
});

test("chance maximum: the game uses it, also before the first command", async () => {
  await openTwoRooms(async () => {
    await saveChanges({ action: "set-chance-max", max: 2 });
    await add(ids.buy, { afterText: "rolled {chance}" });
  });
  assert.ok(story.chance <= 2);
  const seen = new Set();
  for (let i = 0; i < 40; i++) seen.add((await play("buy sword")).at(-1));
  assert.deepEqual([...seen].sort(), ["rolled 1", "rolled 2"]);
});

test("chance maximum: it is in the zip and in the steps of undo, and wrong ones are refused", async () => {
  assert.equal((await loadInBuilder(zip)).story.chanceMax, 60);
  const set = (max) => saveChanges({ action: "set-chance-max", max });
  assert.equal((await set(100)).story.chanceMax, 100);
  for (const wrong of [1, 0, -5, 1.5, "20", null]) await assert.rejects(set(wrong), /whole number, at least 2/);
  const data = await page.invoke("save-story-zip");
  const undone = await page.invoke("undo");
  assert.equal(undone.label, "variable chance");
  assert.equal(undone.story.chanceMax, 60);
  assert.equal((await page.invoke("redo")).story.chanceMax, 100);
  assert.equal((await loadInBuilder(data)).story.chanceMax, 100);

  const files = await JSZip.loadAsync(data);
  const [file] = files.file(/story.json$/);
  const content = JSON.parse(await file.async("string"));
  assert.equal(content.chanceMax, 100);
  files.file(file.name, JSON.stringify({ ...content, chanceMax: "wrong" }));
  const loaded = await loadInBuilder(await files.generateAsync({ type: "arraybuffer" }));
  assert.equal(loaded.story.chanceMax, 60);
});

test("chance maximum: a new story can have another one", async (t) => {
  // the following tests need the things of the shared story
  t.after(() => open(zip));
  const create = async (options) => (await loadInBuilder(await page.invoke("create-new-story", options))).story.chanceMax;
  assert.equal(await create({ chanceMax: 100 }), 100);
  assert.equal(await create({ chanceMax: "wrong" }), 60);
  assert.equal(await create(), 60);
});

/** What "inventory" lists */
const listInventory = async () => (await play("inventory"))[0].replace(/^You currently own:\s*/, "");

test("inventory text: it is after the things, with the current value", async () => {
  await loadInBuilder(zip);
  await save("variable", { id: ids.money, inventoryText: " {money} gold coins " });
  await save("variable", { name: "gems", value: 0, inventoryText: "{gems} gems", hiddenIfZero: true });
  await open(await page.invoke("save-story-zip"));
  assert.equal(await listInventory(), "15 gold coins.");
  await play("take sword");
  setMoney(0);
  Variable.findByName("gems").update({ value: -1 });
  assert.match(await listInventory(), /^[^,]*sword, 0 gold coins, -1 gems\.$/);
  await play("drop sword");
  Variable.findByName("gems").update({ value: 0 });
  Variable.findByName("money").update({ hiddenIfZero: true });
  assert.match(await listInventory(), /- nothing -$/);
});

test("inventory text: in Japanese", async () => {
  await loadInBuilder(zip);
  await page.invoke("update-story-descriptor", { locale: "japanese" });
  await save("variable", { id: ids.money, inventoryText: "金貨{money}枚" });
  await save("variable", { name: "gems", value: 2, inventoryText: "宝石{gems}個" });
  await open(await page.invoke("save-story-zip"));
  assert.deepEqual(await play("持ち物"), ["現在の持ち物：金貨15枚、宝石2個。"]);
});

test("inventory text: it follows the names of the variables, and undo", async () => {
  await loadInBuilder(zip);
  const gems = await save("variable", { name: "gems", inventoryText: "{gems} gems, not {money}" });
  const texts = async () =>
    Promise.all([ids.money, gems].map(async (id) => (await findEntity("variable", id)).inventoryText ?? null));
  // the name and the text change together, as in the form
  await save("variable", { id: ids.money, name: "coins", inventoryText: "{money} or {coins}" });
  assert.deepEqual(await texts(), ["{coins} or {coins}", "{gems} gems, not {coins}"]);
  await page.invoke("undo");
  assert.deepEqual(await texts(), [null, "{gems} gems, not {money}"]);
});

test("inventory text: it is in the zip, an older story has none, and a wrong one is refused", async () => {
  await loadInBuilder(zip);
  await assert.rejects(save("variable", { id: ids.money, inventoryText: 5 }), /must be a text/);
  await save("variable", { id: ids.money, inventoryText: "{money} coins", hiddenIfZero: true });
  const data = await page.invoke("save-story-zip");
  await save("variable", { id: ids.money, inventoryText: "  " });
  assert.equal((await findEntity("variable", ids.money)).inventoryText, null);
  await loadInBuilder(data);
  const { inventoryText, hiddenIfZero } = await findEntity("variable", ids.money);
  assert.deepEqual({ inventoryText, hiddenIfZero }, { inventoryText: "{money} coins", hiddenIfZero: true });

  const files = await JSZip.loadAsync(data);
  const [file] = files.file(/story.json$/);
  const content = JSON.parse(await file.async("string"));
  for (const row of Object.values(content.db.tables.Variable.by.id)) {
    delete row.inventoryText;
    delete row.hiddenIfZero;
  }
  files.file(file.name, JSON.stringify(content));
  await open(await files.generateAsync({ type: "arraybuffer" }));
  assert.match(await listInventory(), /- nothing -$/);
});

const CHANGE_TEXTS = {
  increaseText: " You gain {money:change} coins, and have {money}. ",
  decreaseText: "You lose {Money:change} coins.",
};

test("change texts: the game prints the total change of a command, after the other texts", async () => {
  await loadInBuilder(zip);
  await save("variable", { id: ids.money, ...CHANGE_TEXTS });
  await open(await page.invoke("save-story-zip"));
  const buy = async () => (await play("buy sword")).slice(1);
  await addOnVariable(ids.buy, { ...spend(10), afterText: "Paid." });
  assert.deepEqual(await buy(), ["Paid.", "You lose 10 coins."]);
  await addOnVariable(ids.buy, { ...spend(13), operator: "+", afterText: "A refund." });
  assert.deepEqual(await buy(), ["Paid.", "A refund.", "You gain 3 coins, and have 8."]);
  // the changes cancel each other
  await addOnVariable(ids.buy, spend(3));
  assert.deepEqual(await buy(), ["Paid.", "A refund."]);
});

test("change texts: nothing is printed if the action is refused, or the value stays the same", async () => {
  await loadInBuilder(zip);
  await save("variable", { id: ids.money, ...CHANGE_TEXTS });
  await open(await page.invoke("save-story-zip"));
  await addOnVariable(ids.buy, { ...spend(10), conditions: atLeast(100), otherwiseText: "No." });
  assert.deepEqual(await play("buy sword"), ["No."]);
  for (const row of variableConsequences.ThingOnVariable.findAll()) row.destroy();
  await addOnVariable(ids.buy, { VariableId: ids.money, operator: "=", value: 15 });
  assert.equal((await play("buy sword")).length, 1);
});

test("change texts: they follow the name, are in the zip, and a wrong one is refused", async () => {
  await loadInBuilder(zip);
  await assert.rejects(save("variable", { id: ids.money, increaseText: 5 }), /must be a text/);
  await save("variable", { id: ids.money, ...CHANGE_TEXTS });
  await save("variable", { id: ids.money, name: "coins", decreaseText: "  " });
  await loadInBuilder(await page.invoke("save-story-zip"));
  const { increaseText, decreaseText } = await findEntity("variable", ids.money);
  assert.equal(increaseText, "You gain {coins:change} coins, and have {coins}.");
  assert.equal(decreaseText, null);
});

test("change texts: elsewhere the placeholder stays as it is written", () => {
  assert.equal(fillPlaceholders("{money:change} {money}", [{ name: "money", value: 5 }]), "{money:change} 5");
});
