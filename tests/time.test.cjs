// The turns, the verb which lets them pass, and what happens when they do
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  page,
  nextMessage,
  startEngine,
  loadInBuilder,
  saveEntity,
  deleteEntity,
  play,
  answerNext,
  playStory,
  editStory,
} = require("./helper.cjs");
const { consequenceTypes } = require("../aftertaste/brew/engine/adb/consequence-types");
const { zeroActionConsequences } = require("../aftertaste/brew/engine/adb/entities/zero-action-consequences");
const { CharacterStatusPossibility } = require("../aftertaste/brew/engine/adb/entities/character-status-possibility");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Variable } = require("../aftertaste/brew/engine/adb/entities/variable");
const { Word } = require("../aftertaste/brew/engine/adb/entities/word");
const { getEntityRepo } = require("../aftertaste/brew/engine/adb/aftertaste-adb");
const SaveGame = require("../aftertaste/brew/engine/game/savegames/save-game");
const story = require("../aftertaste/brew/engine/game/story");

const save = async (type, data) => (await saveEntity(type, data)).savedId;
const waitId = () => Word.findByText("wait").id;

let zip;

/** How many turns a command takes */
async function turnsOf(input) {
  const before = story.turns;
  await play(input);
  return story.turns - before;
}

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", () => page.send("keypress-enter"));
  await loadInBuilder(await page.invoke("create-new-story"));
  const LocationId = Location.findByName("start").id;
  for (const name of ["big lamp", "small lamp"]) {
    await save("thing", { name, LocationId, visible: true, takeable: true, droppable: true });
    const { id: wordId } = Word.findByText(name);
    await save("word", { text: "lamp", type: "name", isThing: true, CanonicalId: wordId });
  }
  zip = await page.invoke("save-story-zip");
  await playStory(zip);
});

beforeEach(() => {
  for (const Entity of [...Object.values(zeroActionConsequences), CharacterStatusPossibility]) {
    for (const row of Entity.findAll()) row.destroy();
  }
});

test("wait takes a turn, also with its short form and when it is repeated", async () => {
  assert.deepEqual(await play("wait"), ["Time passes."]);
  assert.equal(story.turns, 1);
  assert.equal(await turnsOf("z"), 1);
  assert.equal(await turnsOf("again"), 1);
});

test("only what succeeds takes a turn, and take all is only one", async () => {
  for (const input of ["look", "inventory", "stats", "fly up", "xyzzy", "take lamp"]) {
    assert.equal(await turnsOf(input), 0, input);
  }
  // the answer to the question of the last one
  assert.equal(await turnsOf("big"), 1);
  assert.equal(await turnsOf("drop big lamp"), 1);
  assert.equal(await turnsOf("take all"), 1);
});

test("wait can have consequences, and their conditions or a possibility can stop it", async () => {
  const StatusId = Location.findByName("start").StatusId;
  const consequence = { ActionId: waitId(), StatusId, BeforeStatusId: StatusId, AfterStatusId: StatusId };
  const id = await save("zero-location-on-location", { ...consequence, afterText: "A bell rings." });
  // then the location is described again
  assert.deepEqual((await play("wait")).slice(0, 2), ["Time passes.", "A bell rings."]);

  const conditions = [{ type: "turns", operator: "<", value: 0 }];
  await save("zero-location-on-location", { id, conditions, otherwiseText: "No time for that." });
  assert.equal(await turnsOf("wait"), 0);
  assert.deepEqual(await play("wait"), ["No time for that."]);

  const hero = story.getMainCharacter().StatusId;
  const possibility = { StatusId: hero, ActionId: waitId(), possible: false, feedback: "You are in a hurry." };
  await save("character-status-possibility", possibility);
  assert.equal(await turnsOf("wait"), 0);
  assert.ok((await play("wait")).includes("You are in a hurry."));
});

test("wait in Japanese, which does not change the words of an older story", async () => {
  await loadInBuilder(zip);
  for (const text of ["z", "wait"]) Word.findByText(text).destroy();
  const zap = await save("word", { text: "zap", type: "_1_action" });
  await save("word", { text: "z", type: "_1_action", CanonicalId: zap });
  await page.invoke("update-story-descriptor", { locale: "japanese" });
  assert.equal(Word.findByText("z").CanonicalId, zap);

  await playStory();
  assert.deepEqual(await play("待つ"), ["時間が過ぎていきます。"]);
  assert.equal(story.turns, 1);
});

// what happens when a turn passes ////////////////////////////////////////////////////////////////

const value = (name) => Variable.findByName(name).value;
const statusIdOf = (Entity, name) => Entity.findByName(name).StatusId;

let ids, timedZip;

/** A story with a lamp which can be switched on, a box, a cellar under the start, a guard there and a battery with 10 */
async function buildTimedStory() {
  await loadInBuilder(await page.invoke("create-new-story"));
  ids = {};
  ids.start = Location.findByName("start").id;
  ids.cellar = await save("location", { name: "cellar" });
  await save("location-status", { id: statusIdOf(Location, "cellar"), description: "A damp cellar." });
  for (const [from, direction, to] of [
    ["start", "down", ids.cellar],
    ["cellar", "up", ids.start],
  ]) {
    await save("location-x-location", {
      FromStatusId: statusIdOf(Location, from),
      DirectionId: Word.findByText(direction).id,
      ToLocationId: to,
    });
  }
  ids.battery = await save("variable", { name: "battery", value: 10 });
  const isItem = { visible: true, takeable: true, droppable: true };
  ids.lamp = await save("thing", { name: "lamp", LocationId: ids.start, ...isItem });
  ids.off = Thing.findById(ids.lamp).StatusId;
  ids.lit = await save("thing-status", { label: "lit", ThingId: ids.lamp });
  await save("thing", { name: "box", LocationId: ids.start, container: "in", ...isItem });
  ids.boxClosed = await save("thing-status", {
    label: "closed",
    ThingId: Thing.findByName("box").id,
    contents: "hidden",
  });
  await save("character", { name: "guard", LocationId: ids.cellar, visible: true });
  ids.switch = await save("word", { text: "switch", type: "_1_action" });
  const change = { ActionId: ids.switch, afterText: "Click." };
  for (const [from, to] of [
    [ids.off, ids.lit],
    [ids.lit, ids.off],
  ]) {
    await save("thing-on-thing", { ...change, ComplementStatusId: from, BeforeStatusId: from, AfterStatusId: to });
  }
}

/** Opens the story with the consequences which `write` adds */
async function startTimed(write) {
  if (!timedZip) {
    await buildTimedStory();
    timedZip = await page.invoke("save-story-zip");
  }
  await loadInBuilder(timedZip);
  await write();
  await playStory();
}

const onTurn = (type, StatusId, data) => save(type, { moment: "turn", StatusId, ...data });

/** The lamp consumes its battery while it is lit */
const burn = (data = {}) =>
  onTurn("time-thing-on-variable", ids.lit, { VariableId: ids.battery, operator: "-", value: 1, ...data });

/** Only a text, from something which does not change */
const say = (kind, StatusId, afterText, data = {}) =>
  onTurn(`time-${kind}-on-${kind}`, StatusId, {
    BeforeStatusId: StatusId,
    ...(kind === "location" ? { AfterStatusId: StatusId } : {}),
    afterText,
    ...data,
  });

test("a turn passes: a lamp consumes its battery only while it is lit, and not in the turn in which this happens", async () => {
  await startTimed(() => burn({ afterText: "The light is {battery}." }));
  assert.deepEqual(await play("wait"), ["Time passes."]);
  assert.deepEqual(await play("switch lamp"), ["You switch the lamp.", "Click."]);
  assert.equal(value("battery"), 10);
  assert.deepEqual(await play("wait"), ["Time passes.", "The light is 9."]);
  for (const input of ["look", "inventory", "fly up"]) await play(input);
  assert.equal(value("battery"), 9);
  await play("take all");
  assert.equal(value("battery"), 8);
  await play("switch lamp");
  await play("wait");
  assert.equal(value("battery"), 8);
});

test("a turn passes: the text is printed only if the player can see what it is about", async () => {
  await startTimed(async () => {
    await burn({ afterText: "It burns." });
    await save("variable", { id: ids.battery, decreaseText: "Battery: {battery}." });
  });
  await play("switch lamp");
  assert.deepEqual(await play("wait"), ["Time passes.", "It burns.", "Battery: 9."]);
  Thing.findById(ids.lamp).update({ LocationId: Thing.findByName("box").ContentsId });
  assert.deepEqual(await play("wait"), ["Time passes.", "It burns.", "Battery: 8."]);
  Thing.findByName("box").update({ StatusId: ids.boxClosed });
  assert.deepEqual(await play("wait"), ["Time passes."]);
  assert.ok(!(await play("down")).includes("It burns."));
  assert.equal(value("battery"), 6);
});

test("a turn passes: those of a location happen only while the main character is there, also when it enters", async () => {
  await startTimed(() => say("location", statusIdOf(Location, "cellar"), "It drips."));
  assert.deepEqual(await play("wait"), ["Time passes."]);
  const printed = await play("down");
  // after the description of the location
  assert.equal(printed.at(-1), "It drips.");
  assert.ok(printed.at(-2).startsWith("A damp cellar."));
  assert.deepEqual(await play("wait"), ["Time passes.", "It drips."]);
  assert.ok(!(await play("up")).includes("It drips."));
});

test("a turn passes: the main character is moved, and then the new location is described", async () => {
  const hero = () => story.getMainCharacter().StatusId;
  await startTimed(() =>
    onTurn("time-character-on-character", hero(), {
      BeforeStatusId: hero(),
      ToLocationId: ids.cellar,
      afterText: "The floor collapses.",
      conditions: [{ type: "turns", operator: "=", value: 2 }],
    }),
  );
  assert.deepEqual(await play("wait"), ["Time passes."]);
  const printed = await play("wait");
  assert.deepEqual(printed.slice(0, 2), ["Time passes.", "The floor collapses."]);
  assert.ok(printed[2].startsWith("A damp cellar."));
  assert.equal(printed.length, 3);
});

test("a turn passes: what happens elsewhere does not describe the location again", async () => {
  await startTimed(async () => {
    const LocationId = ids.cellar;
    const flooded = await save("location-status", { label: "flooded", LocationId, description: "Water." });
    const StatusId = statusIdOf(Character, "guard");
    await onTurn("time-character-on-location", StatusId, {
      BeforeStatusId: statusIdOf(Location, "cellar"),
      AfterStatusId: flooded,
      afterText: "A pipe breaks.",
    });
    // the guard appears in the description, but there is a text for it
    await say("character", StatusId, null, { ToLocationId: ids.start, arrivalText: "A guard walks in." });
  });
  assert.deepEqual(await play("wait"), ["Time passes.", "A guard walks in."]);
  assert.equal(Location.findByName("cellar").getStatus().label, "flooded");
});

test("a turn passes: all the conditions are checked before the changes", async () => {
  const when = (operator, number) => ({
    conditions: [{ type: "variable", VariableId: ids.battery, operator, value: number }],
  });
  await startTimed(async () => {
    await burn({ ...when("=", 10), afterText: "First." });
    await burn({ ...when("=", 9), afterText: "Second." });
  });
  await play("switch lamp");
  assert.deepEqual(await play("wait"), ["Time passes.", "First."]);
  assert.deepEqual(await play("wait"), ["Time passes.", "Second."]);
  assert.deepEqual(await play("wait"), ["Time passes."]);
});

test("a turn passes: a status inherits what happens, also in the turn in which it begins, or negates it", async () => {
  await startTimed(async () => {
    await say("thing", ids.off, "Tick.");
  });
  assert.deepEqual(await play("switch lamp"), ["You switch the lamp.", "Click.", "Tick."]);
  assert.deepEqual(await play("wait"), ["Time passes.", "Tick."]);

  await startTimed(async () => {
    await say("thing", ids.off, "Tick.");
    await say("thing", ids.lit, null, { negated: true });
  });
  assert.deepEqual(await play("wait"), ["Time passes.", "Tick."]);
  await play("switch lamp");
  assert.deepEqual(await play("wait"), ["Time passes."]);
});

test("a turn passes: the transitions of a command and of what happens after it are all shown, each one once", async () => {
  const addGroup = (name) => save("text-group", { name, texts: [{ text: `Page of ${name}.`, position: 0 }] });
  await startTimed(async () => {
    const TransitionId = await addGroup("switched");
    const { id } = getEntityRepo("thing-on-thing").findByWhere({ ComplementStatusId: ids.off });
    await save("thing-on-thing", { id, TransitionId });
    await say("thing", ids.off, null, { TransitionId: await addGroup("first") });
    await say("character", statusIdOf(Character, "guard"), null, { TransitionId: await addGroup("second") });
  });
  const pagesOf = async (input) => (await play(input)).filter((text) => text.startsWith("Page"));
  assert.deepEqual(await pagesOf("switch lamp"), ["Page of switched.", "Page of first.", "Page of second."]);
  assert.deepEqual(await pagesOf("wait"), []);
});

test("a turn passes: a finale ends the game", async () => {
  await startTimed(async () => {
    const FinaleId = await save("text-group", { name: "late", texts: [{ text: "Too late.", position: 0 }] });
    const conditions = [{ type: "turns", operator: ">=", value: 2 }];
    await say("character", story.getMainCharacter().StatusId, "The bell tolls.", { FinaleId, conditions });
  });
  assert.deepEqual(await play("wait"), ["Time passes."]);
  const printed = [];
  const listener = (text) => printed.push(text);
  page.on("terminal-print", listener);
  const end = nextMessage("terminal-print", (text) => text.includes("Too late."));
  page.send("terminal-input", "wait");
  await end;
  page.off("terminal-print", listener);
  assert.ok(printed.includes("The bell tolls."));
});

test("a turn passes: the changes are in the saved games, and a restart forgets them", async () => {
  await startTimed(() => burn());
  await play("switch lamp");
  await play("wait");
  const saved = SaveGame.saveFileContents();
  await play("wait");
  assert.equal(value("battery"), 8);
  answerNext(true);
  await play("restart");
  assert.equal(value("battery"), 10);
  await play("wait");
  assert.equal(value("battery"), 10);
  SaveGame.loadFromFile(saved);
  assert.equal(value("battery"), 9);
  await play("wait");
  assert.equal(value("battery"), 8);
});

for (const { type, owner, target } of consequenceTypes.filter(({ isTimed }) => isTimed)) {
  test(`${type} happens in the game`, async () => {
    const hero = () => story.getMainCharacter();
    const find = {
      thing: () => Thing.findById(ids.lamp),
      location: () => Location.findById(ids.start),
      character: hero,
    };
    await startTimed(async () => {
      if (target === "variable") {
        await onTurn(type, find[owner]().StatusId, {
          VariableId: ids.battery,
          operator: "+",
          value: 5,
          afterText: "Now.",
        });
        return;
      }
      const ownerColumn = { thing: "ThingId", location: "LocationId", character: "CharacterId" }[target];
      const data = { [ownerColumn]: find[target]().id, label: "changed" };
      await onTurn(type, find[owner]().StatusId, {
        BeforeStatusId: find[target]().StatusId,
        AfterStatusId: await save(`${target}-status`, data),
        afterText: "Now.",
      });
    });
    assert.deepEqual((await play("wait")).slice(0, 2), ["Time passes.", "Now."]);
    if (target === "variable") assert.equal(value("battery"), 15);
    else assert.equal(find[target]().getStatus().label, "changed");
  });
}

test("a turn passes: what is wrong is refused, and the author can undo", async () => {
  await startTimed(() => burn());
  await loadInBuilder(timedZip);
  await assert.rejects(burn({ moment: "sometimes" }), /is not a moment/);
  await assert.rejects(burn({ moment: null }), /is not a moment/);
  await assert.rejects(burn({ negated: false, value: "many" }), /wrong change/);
  const initial = { BeforeStatusId: ids.off, negated: true };
  await assert.rejects(onTurn("time-thing-on-thing", ids.off, initial), /does not inherit/);

  const id = await burn();
  await assert.rejects(deleteEntity("variable", ids.battery), /is used by a consequence of "lamp"/);
  await page.invoke("undo");
  assert.equal(getEntityRepo("time-thing-on-variable").findById(id), null);
});

test("a turn passes: a story with a moment of a newer version is refused", async () => {
  await loadInBuilder(timedZip);
  await burn();
  const newer = await editStory(await page.invoke("save-story-zip"), ({ db }) => {
    for (const row of Object.values(db.tables.TimeThingOnVariable.by.id)) row.moment = "midnight";
  });
  await assert.rejects(loadInBuilder(newer), /midnight/);
});

test("a turn passes: an older story gets wait, and keeps its own word z", async () => {
  await loadInBuilder(timedZip);
  for (const text of ["z", "wait"]) Word.findByText(text).destroy();
  const zap = await save("word", { text: "zap", type: "_1_action" });
  await save("word", { text: "z", type: "_1_action", CanonicalId: zap });
  const { changed } = await saveEntity("time-thing-on-variable", {
    moment: "turn",
    StatusId: ids.lit,
    VariableId: ids.battery,
    operator: "-",
    value: 1,
  });
  assert.deepEqual(
    changed.find(({ type }) => type === "word").rows.map(({ text }) => text),
    ["wait"],
  );
  assert.equal(Word.findByText("z").CanonicalId, zap);
});

// what happens as soon as its conditions are true ////////////////////////////////////////////////

const onChange = (type, StatusId, data) => save(type, { moment: "change", StatusId, ...data });

const batteryIs = (operator, number) => ({ type: "variable", VariableId: ids.battery, operator, value: number });
const isInStatusFor = (operator, number) => ({ type: "status-turns", operator, value: number });

/** The lit lamp goes out as soon as the battery ends */
const goOut = (data = {}) =>
  onChange("time-thing-on-thing", ids.lit, {
    BeforeStatusId: ids.lit,
    AfterStatusId: ids.off,
    afterText: "The lamp goes out.",
    conditions: [batteryIs("<=", 0)],
    ...data,
  });

const setBattery = (number) => save("variable", { id: ids.battery, value: number });
const lampStatus = () => Thing.findById(ids.lamp).getStatus().label;

test("as soon as: the lamp goes out in the same turn in which its battery ends", async () => {
  await startTimed(async () => {
    await setBattery(2);
    await burn({ afterText: "Battery {battery}." });
    await goOut();
  });
  await play("switch lamp");
  assert.deepEqual(await play("wait"), ["Time passes.", "Battery 1."]);
  assert.deepEqual(await play("wait"), ["Time passes.", "Battery 0.", "The lamp goes out."]);
  assert.deepEqual(await play("wait"), ["Time passes."]);
  // in a status which begins when the conditions are already true
  assert.deepEqual(await play("switch lamp"), ["You switch the lamp.", "Click.", "The lamp goes out."]);
  assert.equal(lampStatus(), "initial");
});

test("as soon as: another thing gets a status, each time that it does", async () => {
  await startTimed(() =>
    onChange("time-thing-on-thing", ids.boxClosed, {
      BeforeStatusId: ids.boxClosed,
      afterText: "The box glows.",
      conditions: [{ type: "thing-status", ThingId: ids.lamp, operator: "is", StatusId: ids.lit }],
    }),
  );
  Thing.findByName("box").update({ StatusId: ids.boxClosed });
  assert.deepEqual(await play("wait"), ["Time passes."]);
  const glows = ["You switch the lamp.", "Click.", "The box glows."];
  assert.deepEqual(await play("switch lamp"), glows);
  assert.deepEqual(await play("wait"), ["Time passes."]);
  assert.deepEqual(await play("switch lamp"), ["You switch the lamp.", "Click."]);
  assert.deepEqual(await play("switch lamp"), glows);
});

test("as soon as: it happens once, and again only after the conditions were false", async () => {
  const hero = () => story.getMainCharacter().StatusId;
  await startTimed(async () => {
    const data = { BeforeStatusId: hero(), afterText: "Now.", conditions: [batteryIs(">=", 5)] };
    await onChange("time-character-on-character", hero(), data);
  });
  // the conditions are already true when the game starts
  assert.deepEqual(await play("wait"), ["Time passes."]);

  await startTimed(async () => {
    await setBattery(0);
    const data = { VariableId: ids.battery, operator: "+", value: 1 };
    await onTurn("time-character-on-variable", hero(), data);
    for (const [number, reset] of [
      [2, false],
      [3, true],
    ]) {
      await onChange("time-character-on-variable", hero(), {
        VariableId: ids.battery,
        operator: reset ? "=" : "+",
        value: 0,
        afterText: `It is ${number}.`,
        conditions: [batteryIs(">=", number)],
      });
    }
  });
  const printed = [];
  for (let i = 0; i < 6; i++) printed.push((await play("wait")).slice(1));
  assert.deepEqual(printed, [[], ["It is 2."], ["It is 3."], [], ["It is 2."], ["It is 3."]]);
});

test("as soon as: what happens can make other conditions true, and each one happens once in a turn", async () => {
  const hero = () => story.getMainCharacter().StatusId;
  await startTimed(async () => {
    const toggle = (from, to) =>
      onChange("time-character-on-variable", hero(), {
        VariableId: ids.battery,
        operator: "=",
        value: to,
        afterText: `From ${from} to ${to}.`,
        conditions: [batteryIs("=", from)],
      });
    await onTurn("time-character-on-variable", hero(), { VariableId: ids.battery, operator: "=", value: 1 });
    await toggle(2, 1);
    await toggle(1, 2);
  });
  assert.deepEqual(await play("wait"), ["Time passes.", "From 1 to 2.", "From 2 to 1."]);
});

test("as soon as: a finale stops what would follow", async () => {
  const hero = () => story.getMainCharacter().StatusId;
  await startTimed(async () => {
    await onTurn("time-character-on-variable", hero(), { VariableId: ids.battery, operator: "=", value: 0 });
    const FinaleId = await save("text-group", { name: "death", texts: [{ text: "You are dead.", position: 0 }] });
    await onChange("time-character-on-variable", hero(), {
      VariableId: ids.battery,
      operator: "-",
      value: 1,
      FinaleId,
      afterText: "Your heart stops.",
      conditions: [batteryIs("<=", 0)],
    });
    await onChange("time-character-on-character", hero(), {
      BeforeStatusId: hero(),
      afterText: "Never.",
      conditions: [batteryIs("<", 0)],
    });
  });
  const printed = [];
  const listener = (text) => printed.push(text);
  page.on("terminal-print", listener);
  const end = nextMessage("terminal-print", (text) => text.includes("You are dead."));
  page.send("terminal-input", "wait");
  await end;
  page.off("terminal-print", listener);
  assert.ok(printed.includes("Your heart stops."));
  assert.ok(!printed.includes("Never."));
});

test("as soon as: what a status inherits does not happen again when the status changes", async () => {
  await startTimed(async () => {
    await setBattery(0);
    await onChange("time-thing-on-thing", ids.off, {
      BeforeStatusId: ids.off,
      afterText: "Empty.",
      conditions: [batteryIs("<=", 0)],
    });
  });
  assert.deepEqual(await play("switch lamp"), ["You switch the lamp.", "Click."]);
  assert.deepEqual(await play("switch lamp"), ["You switch the lamp.", "Click."]);
});

test("as soon as: for a location, each time the main character enters while the conditions are true", async () => {
  await startTimed(async () => {
    const StatusId = statusIdOf(Location, "cellar");
    await onChange("time-location-on-location", StatusId, {
      BeforeStatusId: StatusId,
      AfterStatusId: StatusId,
      afterText: "A rat flees.",
      conditions: [batteryIs(">", 0)],
    });
  });
  assert.equal((await play("down")).at(-1), "A rat flees.");
  assert.deepEqual(await play("wait"), ["Time passes."]);
  assert.ok(!(await play("up")).includes("A rat flees."));
  assert.equal((await play("down")).at(-1), "A rat flees.");
});

test("turns in this status: they start from 0 when the status begins, and are in the saved games", async () => {
  await startTimed(async () => {
    const BeforeStatusId = ids.lit;
    const explode = { BeforeStatusId, afterText: "Boom.", conditions: [isInStatusFor("=", 3)] };
    await onTurn("time-thing-on-thing", ids.lit, explode);
    const warn = { BeforeStatusId, afterText: "It hisses.", conditions: [isInStatusFor(">=", 2)] };
    await onChange("time-thing-on-thing", ids.lit, warn);
  });
  await play("wait");
  await play("wait");
  assert.deepEqual(await play("switch lamp"), ["You switch the lamp.", "Click."]);
  assert.deepEqual(await play("wait"), ["Time passes."]);
  const saved = SaveGame.saveFileContents();
  const expectBoom = async () => {
    assert.deepEqual(await play("wait"), ["Time passes.", "It hisses."]);
    assert.deepEqual(await play("wait"), ["Time passes.", "Boom."]);
    assert.deepEqual(await play("wait"), ["Time passes."]);
  };
  await expectBoom();
  SaveGame.loadFromFile(saved);
  await expectBoom();
  // it starts again with the status
  await play("switch lamp");
  await play("switch lamp");
  await play("wait");
  await expectBoom();

  answerNext(true);
  await play("restart");
  assert.equal(Thing.findById(ids.lamp).statusTurn ?? null, null);
});

test("turns in this status: also for a status which begins without a command, and for the one at the start", async () => {
  await startTimed(async () => {
    await onTurn("time-thing-on-thing", ids.off, {
      BeforeStatusId: ids.off,
      AfterStatusId: ids.lit,
      afterText: "It lights up.",
      conditions: [isInStatusFor("=", 2)],
    });
    await onTurn("time-thing-on-thing", ids.lit, {
      BeforeStatusId: ids.lit,
      AfterStatusId: ids.off,
      afterText: "It fades.",
      conditions: [isInStatusFor("=", 1)],
    });
  });
  const printed = [];
  for (let i = 0; i < 6; i++) printed.push((await play("wait")).slice(1));
  assert.deepEqual(printed, [[], ["It lights up."], ["It fades."], [], ["It lights up."], ["It fades."]]);
});

test("as soon as: what could be true by chance, or always, is refused", async () => {
  await loadInBuilder(timedZip);
  const wrong = /needs at least one, and none which is random/;
  for (const conditions of [
    null,
    [],
    [batteryIs("=", "random(1, 6)")],
    [batteryIs("=", 1), { type: "chance", operator: "=", value: 1 }],
    [{ type: "random", random: "random(1, 6)", operator: "=", value: 1 }],
  ]) {
    await assert.rejects(goOut({ conditions }), wrong, JSON.stringify(conditions));
  }
  const id = await goOut();
  await assert.rejects(save("time-thing-on-thing", { id, conditions: [] }), wrong);
  // they are allowed when a turn passes, and what happens can be random
  await save("time-thing-on-thing", { id, moment: "turn", conditions: [batteryIs("=", "random(1, 6)")] });
  await onChange("time-thing-on-variable", ids.lit, {
    VariableId: ids.battery,
    operator: "+",
    value: "random(1, 6)",
    conditions: [batteryIs("=", 0)],
  });

  await assert.rejects(
    save("thing-on-thing", {
      ActionId: ids.switch,
      ComplementStatusId: ids.off,
      BeforeStatusId: ids.off,
      conditions: [isInStatusFor("=", 1)],
    }),
    /only what happens without a command/,
  );
});

test("as soon as: a status can negate what it inherits", async () => {
  await startTimed(async () => {
    await setBattery(1);
    await onChange("time-thing-on-thing", ids.off, {
      BeforeStatusId: ids.off,
      afterText: "Empty.",
      conditions: [batteryIs("<=", 0)],
    });
    await onChange("time-thing-on-thing", ids.lit, { BeforeStatusId: ids.lit, negated: true });
    await burn();
  });
  await play("switch lamp");
  assert.deepEqual(await play("wait"), ["Time passes."]);
  // now the conditions are true in a status which has it
  assert.deepEqual(await play("switch lamp"), ["You switch the lamp.", "Click.", "Empty."]);
});

// characters who move ////////////////////////////////////////////////////////////////////////////

const guard = () => Character.findByName("guard");
const isIn = (LocationId) => ({ type: "character", CharacterId: guard().id, operator: "in", LocationId });

/** The guard goes up and down, a step at each turn. It starts from the cellar */
async function patrol(data = {}) {
  const step = (from, to) =>
    onTurn("time-character-on-character", guard().StatusId, {
      BeforeStatusId: guard().StatusId,
      ToLocationId: to,
      conditions: [isIn(from)],
      ...data,
    });
  return [await step(ids.cellar, ids.start), await step(ids.start, ids.cellar)];
}

test("a route: a character moves one step at each turn, and the player reads when it arrives and leaves", async () => {
  await startTimed(() => patrol());
  assert.deepEqual(await play("wait"), ["Time passes.", "Guard arrives."]);
  assert.equal(guard().LocationId, ids.start);
  assert.deepEqual(await play("wait"), ["Time passes.", "Guard leaves."]);
  // it is still in the description of the location
  const printed = await play("down");
  assert.match(printed.at(-2), /^A damp cellar\.[^]*Guard/);
  assert.equal(printed.at(-1), "Guard leaves.");
  assert.equal(guard().LocationId, ids.start);
  const saved = SaveGame.saveFileContents();
  assert.deepEqual(await play("wait"), ["Time passes.", "Guard arrives."]);
  SaveGame.loadFromFile(saved);
  assert.equal(guard().LocationId, ids.start);
});

test("a route: with the texts of the author, and the names of the character", async () => {
  await startTimed(() => patrol({ afterText: "He goes, {battery}.", arrivalText: "He comes, {battery}." }));
  assert.deepEqual(await play("wait"), ["Time passes.", "He comes, 10."]);
  assert.deepEqual(await play("wait"), ["Time passes.", "He goes, 10."]);

  await startTimed(async () => {
    await patrol();
    await save("character-status", { id: guard().StatusId, presence: "an old man", reference: "the old man" });
  });
  assert.deepEqual(await play("wait"), ["Time passes.", "An old man arrives."]);
  assert.deepEqual(await play("wait"), ["Time passes.", "The old man leaves."]);
});

test("a route: nobody reads about an invisible character, or one who moves elsewhere", async () => {
  await startTimed(async () => {
    await patrol({ afterText: "He goes.", arrivalText: "He comes." });
    await save("character", { id: guard().id, visible: false });
  });
  for (const LocationId of [ids.start, ids.cellar]) {
    assert.deepEqual(await play("wait"), ["Time passes."]);
    assert.equal(guard().LocationId, LocationId);
  }

  await startTimed(async () => {
    const attic = await save("location", { name: "attic" });
    await onTurn("time-character-on-character", guard().StatusId, {
      BeforeStatusId: guard().StatusId,
      ToLocationId: attic,
      afterText: "He goes.",
      arrivalText: "He comes.",
    });
  });
  assert.deepEqual(await play("wait"), ["Time passes."]);
  assert.equal(guard().getLocation().name, "attic");
  // it is already there
  assert.deepEqual(await play("wait"), ["Time passes."]);
});

test("a route: in Japanese", async () => {
  await startTimed(async () => {
    await patrol();
    await page.invoke("update-story-descriptor", { locale: "japanese" });
  });
  assert.deepEqual(await play("待つ"), ["時間が過ぎていきます。", "Guardがやって来ます。"]);
  assert.deepEqual(await play("待つ"), ["時間が過ぎていきます。", "Guardが去っていきます。"]);
});

test("a condition on a character is also for a verb, and the character cannot be deleted while it is needed", async () => {
  const isNotHere = () => ({ ...isIn(ids.start), operator: "not-in" });
  const addToSwitch = async (conditions) => {
    const { id } = getEntityRepo("thing-on-thing").findByWhere({ ComplementStatusId: ids.off });
    await save("thing-on-thing", { id, conditions, otherwiseText: "The guard stops you." });
  };
  await startTimed(async () => {
    await patrol();
    await addToSwitch([isNotHere()]);
  });
  await play("wait");
  assert.deepEqual(await play("switch lamp"), ["The guard stops you."]);
  await play("wait");
  assert.ok((await play("switch lamp")).includes("Click."));

  await loadInBuilder(timedZip);
  await patrol();
  await assert.rejects(addToSwitch([{ ...isNotHere(), CharacterId: 9999 }]), /character 9999 not found/);
  await addToSwitch([isNotHere()]);
  await assert.rejects(deleteEntity("character", guard().id), /"guard" is used by a consequence of "lamp"/);
  await addToSwitch([]);
  // its own route does not keep it
  await deleteEntity("character", guard().id);
  assert.equal(guard(), null);
});

test("a route: renaming a variable changes the text of the arrival", async () => {
  await loadInBuilder(timedZip);
  const [id] = await patrol({ arrivalText: "He has {battery}." });
  await save("variable", { id: ids.battery, name: "charge" });
  assert.equal(getEntityRepo("time-character-on-character").findById(id).arrivalText, "He has {charge}.");
});

// characters who wander or follow ////////////////////////////////////////////////////////////////

/**
 * Adds an attic, which is over the start, and moves the guard at each turn. The cellar is under the start
 * @param {Object} exitUp - Other data of the exit from the start to the attic
 */
async function addMovement(movement, data = {}, exitUp = {}) {
  ids.attic = await save("location", { name: "attic" });
  for (const [from, direction, to, others] of [
    ["start", "up", ids.attic, exitUp],
    ["attic", "down", ids.start, {}],
  ]) {
    const FromStatusId = statusIdOf(Location, from);
    const DirectionId = Word.findByText(direction).id;
    await save("location-x-location", { FromStatusId, DirectionId, ToLocationId: to, ...others });
  }
  const StatusId = guard().StatusId;
  return await onTurn("time-character-on-character", StatusId, { BeforeStatusId: StatusId, movement, ...data });
}

const guardPlace = () => guard().getLocation().name;

/** Where the guard is after each of some turns */
async function walk(turns) {
  const places = [];
  for (let i = 0; i < turns; i++) {
    await play("wait");
    places.push(guardPlace());
  }
  return places;
}

test("a character wanders through the exits, one step at each turn", async () => {
  await startTimed(() => addMovement("wander"));
  assert.deepEqual(await play("wait"), ["Time passes.", "Guard arrives."]);
  const places = await walk(60);
  places.forEach((place, i) => assert.equal(place === "start", i % 2 === 1, `${i} ${place}`));
  assert.deepEqual([...new Set(places)].sort(), ["attic", "cellar", "start"]);
});

test("a character wanders only in its locations, and can enter them from another one", async () => {
  await startTimed(() => addMovement("wander", { within: [ids.start, ids.attic] }));
  assert.deepEqual(await walk(5), ["start", "attic", "start", "attic", "start"]);

  await startTimed(() => addMovement("wander", { within: [ids.cellar], afterText: "Gone.", arrivalText: "Here." }));
  assert.deepEqual(await play("wait"), ["Time passes."]);
  assert.equal(guardPlace(), "cellar");
});

test("a character does not use the exits which are closed or require a verb, but those which require go", async () => {
  for (const [exit, hasWay] of [
    [{ VerbId: () => Word.findByText("fly").id }, false],
    [{ VerbId: () => Word.findByText("go").id }, true],
  ]) {
    await startTimed(() => addMovement("wander", {}, { VerbId: exit.VerbId() }));
    assert.equal((await walk(40)).includes("attic"), hasWay);
  }

  // the exits are those of the current status
  await startTimed(async () => {
    await addMovement("wander");
    const FromStatusId = await save("location-status", { label: "closed", LocationId: ids.cellar });
    await save("location-x-location", { FromStatusId, DirectionId: Word.findByText("up").id, negated: true });
    await save("location", { id: ids.cellar, StatusId: FromStatusId });
  });
  assert.deepEqual(await walk(3), ["cellar", "cellar", "cellar"]);
});

test("a character follows the main one: it takes the shortest way, and arrives after it", async () => {
  await startTimed(() => addMovement("follow"));
  let printed = await play("up");
  assert.equal(guardPlace(), "start");
  assert.ok(!printed.includes("Guard arrives."));
  printed = await play("wait");
  assert.deepEqual(printed, ["Time passes.", "Guard arrives."]);
  // it is already here
  assert.deepEqual(await play("wait"), ["Time passes."]);
  printed = await play("down");
  assert.equal(guardPlace(), "start");
  assert.equal(printed.at(-1), "Guard arrives.");
});

test("a character follows the main one only through its locations, and the rest happens also if it cannot move", async () => {
  await startTimed(async () => {
    await addMovement("follow", { within: [ids.attic], afterText: "Gone.", arrivalText: "Here." });
    await onTurn("time-character-on-variable", guard().StatusId, { VariableId: ids.battery, operator: "-", value: 1 });
  });
  assert.deepEqual(await play("wait"), ["Time passes."]);
  assert.equal(guardPlace(), "cellar");
  assert.equal(value("battery"), 9);
});

test("a movement: what is wrong is refused, and its locations cannot be deleted", async () => {
  await loadInBuilder(timedZip);
  const type = "time-character-on-character";
  const id = await addMovement("wander", { within: [] });
  const row = () => getEntityRepo(type).findById(id);
  assert.equal(row().within, null);
  await save(type, { id, within: [ids.attic, ids.start, ids.attic] });
  assert.deepEqual(row().within, [ids.start, ids.attic]);
  await assert.rejects(deleteEntity("location", ids.attic), /"attic" is used by a consequence of "guard"/);
  await assert.rejects(save(type, { id, movement: "teleport" }), /is not a movement/);
  await assert.rejects(save(type, { id, within: [9999] }), /location 9999 not found/);
  await assert.rejects(save(type, { id, within: "start" }), /wrong locations/);
  await assert.rejects(save(type, { id, ToLocationId: ids.start }), /cannot also move/);
  const hero = story.getMainCharacter().StatusId;
  const wrong = onTurn(type, hero, { BeforeStatusId: hero, movement: "follow" });
  await assert.rejects(wrong, /main character cannot/);

  await save(type, { id, movement: null, ToLocationId: ids.start });
  assert.equal(row().within, null);
  await deleteEntity("location", ids.attic);
});

test("is a multiple of: something happens every few turns, such as a slow character who follows", async () => {
  await loadInBuilder(zip);
  const hero = Character.findAll()[0];
  const { id: startId } = Location.findByName("start");
  const hall = await save("location", { name: "hall" });
  const id = await save("character", { name: "snail", LocationId: startId, visible: true });
  const { StatusId } = Character.findById(id);
  const conditions = [{ type: "turns", operator: "multiple-of", value: 2 }];
  const row = { moment: "turn", StatusId, BeforeStatusId: StatusId };
  await save("time-character-on-character", { ...row, movement: "follow", conditions });
  const count = async (name, condition) => {
    const VariableId = await save("variable", { name, value: 0 });
    const change = { moment: "turn", StatusId, VariableId, operator: "+", value: 1 };
    await save("time-character-on-variable", { ...change, conditions: [condition] });
  };
  await count("others", { type: "turns", operator: "not-multiple-of", value: 3 });
  await count("zero", { type: "turns", operator: "multiple-of", value: 0 });
  const start = Location.findById(startId);
  const exit = { statusId: start.StatusId, directionId: Word.findByText("north").id, locationId: hall, verbId: null };
  await page.invoke("save-changes", [{ action: "set-direction", ...exit }]);
  assert.equal(hero.LocationId, startId);

  await playStory();
  const snail = Character.findByName("snail");
  await play("north");
  assert.equal(story.turns, 1);
  assert.equal(snail.LocationId, startId);
  await play("wait");
  assert.equal(snail.LocationId, hall);
  await play("wait. wait. wait. wait");
  assert.equal(story.turns, 6);
  // 1, 2, 4 and 5
  assert.equal(Variable.findByName("others").value, 4);
  assert.equal(Variable.findByName("zero").value, 0);
});
