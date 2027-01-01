// Plays test-consequences.zip, which has one consequence for each type. They depend on each other, so the order matters
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { page, nextMessage, startEngine, readStory, play } = require("./helper.cjs");
const { consequenceTypes } = require("../aftertaste/brew/engine/adb/consequence-types");

const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");
const { Variable } = require("../aftertaste/brew/engine/adb/entities/variable");

/** What a consequence can change in each entity: { name: { status, visible, location } }, or { value } for a variable */
function getState() {
  const state = {};
  for (const Entity of [Thing, Location, Character]) {
    for (const row of Entity.findAll()) {
      const status = row.getStatus()?.label;
      state[row.name] =
        Entity === Location ? { status } : { status, visible: row.visible, location: row.getLocation().name };
    }
  }
  for (const { name, value } of Variable.findAll()) state[name] = { value };
  return state;
}

/** Only what is different: { name: { status: "open" } } */
function getChanges(before, after) {
  const changes = {};
  for (const [name, values] of Object.entries(after)) {
    const changed = Object.entries(values).filter(([key, value]) => value !== before[name][key]);
    if (changed.length > 0) changes[name] = Object.fromEntries(changed);
  }
  return changes;
}

/**
 * - `reply` is what is printed first, and `text` is the feedback of the consequence
 * - `changes` are all the entities which change
 * - `examine` is an input which shows the change to the player, with the last line which it prints. The changes of the
 *   location do not need it, because its new description is printed at once
 */
const STEPS = [
  {
    type: "thing-on-thing",
    input: "pull lever",
    reply: "You pull the lever.",
    text: "[C01] A hatch appears.",
    changes: { "hatch": { visible: true } },
    examine: ["examine hatch", "HATCH INITIAL."],
  },
  {
    type: "thing-on-location",
    input: "light lamp",
    reply: "You light the lamp.",
    text: "[C02] Consequence 2 happened.",
    changes: { "start": { status: "loc2" } },
  },
  {
    type: "thing-on-character",
    input: "ring bell",
    reply: "You ring the bell.",
    text: "[C03] Consequence 3 happened.",
    changes: { "guard": { status: "awake" } },
    examine: ["examine guard", "GUARD AWAKE."],
  },
  {
    type: "thing-thing-on-thing",
    input: "unlock chest with key",
    reply: "You unlock the chest with the key.",
    text: "[C04] Consequence 4 happened.",
    changes: { "chest": { status: "open" } },
    contents: "In the chest: a pearl.",
    examine: ["examine chest", "CHEST OPEN."],
  },
  {
    type: "thing-thing-on-location",
    input: "unlock door with key",
    reply: "You unlock the door with the key.",
    text: "[C05] Consequence 5 happened.",
    changes: { "start": { status: "loc5" } },
  },
  {
    type: "thing-thing-on-character",
    input: "hit vase with hammer",
    reply: "You hit the vase with the hammer.",
    text: "[C06] Consequence 6 happened.",
    changes: { "guard": { status: "angry" } },
    examine: ["examine guard", "GUARD ANGRY."],
  },
  {
    type: "thing-character-on-thing",
    input: "give key to goblin",
    reply: "You give the key to Goblin.",
    text: "[C07] Consequence 7 happened.",
    changes: { "key": { visible: false } },
    examine: ["examine key", "You can't see any key here."],
  },
  {
    type: "thing-character-on-location",
    input: "give torch to mage",
    reply: "You give the torch to Mage.",
    text: "[C08] Consequence 8 happened.",
    changes: { "start": { status: "loc8" } },
  },
  {
    type: "thing-character-on-character",
    input: "give coin to goblin",
    reply: "You give the coin to Goblin.",
    text: "[C09] Consequence 9 happened.",
    changes: { "goblin": { status: "friendly" } },
    examine: ["examine goblin", "GOBLIN FRIENDLY."],
  },
  {
    type: "character-on-thing",
    input: "search mage",
    reply: "You search Mage.",
    text: "[C10] Consequence 10 happened.",
    changes: { "sword": { visible: true } },
    examine: ["examine sword", "SWORD INITIAL."],
  },
  {
    type: "character-on-location",
    input: "push mage",
    reply: "You push Mage.",
    text: "[C11] Consequence 11 happened.",
    changes: { "start": { status: "loc11" } },
  },
  {
    type: "character-on-character",
    input: "greet king",
    reply: "You greet King.",
    text: "[C12] Consequence 12 happened.",
    transition: "TRANSITION TEXT: the king tells you a story.",
    changes: { "king": { status: "happy" } },
    examine: ["examine king", "KING HAPPY."],
  },
  {
    type: "character-thing-on-thing",
    input: "hit mage with sword",
    reply: "You hit Mage with the sword.",
    text: "[C13] Consequence 13 happened.",
    changes: { "sword": { status: "broken" } },
    examine: ["examine sword", "SWORD BROKEN."],
  },
  {
    type: "character-thing-on-location",
    input: "hit mage with staff",
    reply: "You hit Mage with the staff.",
    text: "[C14] Consequence 14 happened.",
    changes: { "start": { status: "loc14" } },
  },
  {
    type: "character-character-on-thing",
    input: "introduce goblin to king",
    reply: "You introduce Goblin to King.",
    text: "[C16] Consequence 16 happened.",
    changes: { "crown": { visible: true } },
    examine: ["examine crown", "CROWN INITIAL."],
  },
  {
    type: "character-character-on-location",
    input: "introduce mage to king",
    reply: "You introduce Mage to King.",
    text: "[C17] Consequence 17 happened.",
    changes: { "start": { status: "loc17" } },
  },
  {
    type: "character-character-on-character",
    input: "introduce mage to guard",
    reply: "You introduce Mage to Guard.",
    text: "[C18] Consequence 18 happened.",
    changes: { "guard": { status: "friendly", location: "cellar" } },
    examine: ["examine guard", "Guard is not here."],
  },
  // those of the location are inherited from its initial status
  {
    type: "zero-thing-on-thing",
    input: "chant",
    reply: "Done.",
    text: "[C19] Consequence 19 happened.",
    changes: { "amulet": { status: "glowing" } },
    examine: ["examine amulet", "AMULET GLOWING."],
  },
  {
    type: "zero-thing-on-location",
    input: "whistle",
    reply: "Done.",
    text: "[C20] Consequence 20 happened.",
    changes: { "start": { status: "loc2" } },
  },
  {
    type: "zero-thing-on-character",
    input: "call",
    reply: "Done.",
    text: "[C21] Consequence 21 happened.",
    changes: { "guard": { location: "start" } },
    examine: ["examine guard", "GUARD FRIENDLY."],
  },
  {
    type: "zero-location-on-thing",
    input: "dig",
    reply: "Done.",
    text: "[C22] Consequence 22 happened.",
    changes: { "vase": { visible: false } },
    examine: ["examine vase", "You can't see any vase here."],
  },
  {
    type: "zero-location-on-location",
    input: "wait",
    reply: "Time passes.",
    text: "[C23] Consequence 23 happened.",
    changes: { "start": { status: "loc5" } },
  },
  {
    type: "zero-location-on-character",
    input: "shout",
    reply: "Done.",
    text: "[C24] Consequence 24 happened.",
    changes: { "king": { status: "initial" } },
    examine: ["examine king", "KING INITIAL."],
  },
  {
    type: "zero-character-on-thing",
    input: "think",
    reply: "Done.",
    text: "[C25] Consequence 25 happened.",
    changes: { "torch": { visible: false } },
    examine: ["examine torch", "You can't see any torch here."],
  },
  {
    type: "zero-character-on-location",
    input: "dance",
    reply: "Done.",
    text: "[C26] Consequence 26 happened.",
    changes: { "start": { status: "loc8" } },
  },
  {
    type: "zero-character-on-character",
    input: "sleep",
    reply: "Done.",
    text: "[C27] Consequence 27 happened.",
    changes: { "hero": { status: "rested" } },
  },
  // they start with 5 tokens
  {
    type: "thing-on-variable",
    input: "wipe lamp",
    reply: "You wipe the lamp.",
    text: "[C28] Consequence 28 happened.",
    changes: { "tokens": { value: 10 } },
  },
  {
    type: "thing-thing-on-variable",
    input: "hit staff with hammer",
    reply: "You hit the staff with the hammer.",
    text: "[C29] Consequence 29 happened.",
    changes: { "tokens": { value: 9 } },
  },
  {
    type: "thing-character-on-variable",
    input: "give staff to king",
    reply: "You give the staff to King.",
    text: "[C30] Consequence 30 happened.",
    changes: { "tokens": { value: 3 } },
  },
  {
    type: "character-on-variable",
    input: "search king",
    reply: "You search King.",
    text: "[C31] Consequence 31 happened.",
    changes: { "tokens": { value: 4 } },
  },
  {
    type: "character-thing-on-variable",
    input: "hit king with hammer",
    reply: "You hit King with the hammer.",
    text: "[C32] Consequence 32 happened.",
    changes: { "tokens": { value: 2 } },
  },
  {
    type: "character-character-on-variable",
    input: "introduce king to mage",
    reply: "You introduce King to Mage.",
    text: "[C33] Consequence 33 happened.",
    changes: { "tokens": { value: 10 } },
  },
  {
    type: "zero-thing-on-variable",
    input: "pray",
    reply: "Done.",
    text: "[C34] Consequence 34 happened.",
    changes: { "tokens": { value: 11 } },
  },
  {
    type: "zero-location-on-variable",
    input: "count",
    reply: "Done.",
    text: "[C35] Consequence 35 happened.",
    changes: { "tokens": { value: 8 } },
  },
  {
    type: "zero-character-on-variable",
    input: "bow",
    reply: "Done.",
    text: "[C36] Consequence 36 happened.",
    changes: { "tokens": { value: 0 } },
  },
];

// The last one, because it ends the game
const FINALE = {
  type: "character-thing-on-character",
  input: "hit goblin with hammer",
  reply: "You hit Goblin with the hammer.",
  text: "[C15] Consequence 15 happened.",
  finale: "FINALE TEXT: the goblin is dead, the story ends.",
  changes: { "goblin": { status: "dead" } },
};

let initialState;

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", () => page.send("keypress-enter"));
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", readStory("test-consequences.zip"));
  await prompt;
  initialState = getState();
});

test("all the types are played", () => {
  const played = [...STEPS, FINALE].map(({ type }) => type);
  // those of what is received are in amounts.test.cjs, and those without a command in time.test.cjs
  const types = consequenceTypes.filter(({ isReceive, isTimed }) => !isReceive && !isTimed);
  assert.deepEqual(played.toSorted(), types.map(({ type }) => type).toSorted());
});

test("what is revealed later cannot be seen at the beginning", async () => {
  assert.deepEqual(await play("examine hatch"), ["I don't know what you're talking about."]);
  assert.deepEqual(await play("take pearl"), ["I don't know what you're talking about."]);
  assert.deepEqual(await play("hit mage with sword"), ["I don't know what you're talking about."]);
  assert.deepEqual(getState(), initialState);
});

for (const { type, input, reply, text, transition, changes, contents, examine } of STEPS) {
  test(`${type}: ${input}`, async () => {
    const before = getState();
    const printed = await play(input);
    assert.deepEqual(printed.slice(0, 2), [reply, text]);
    assert.deepEqual(getChanges(before, getState()), changes);

    const status = changes["start"]?.status;
    if (status) {
      assert.equal(printed.length, 3);
      assert.ok(printed[2].startsWith(`START ${status.toUpperCase()}: `), printed[2]);
    } else if (transition) {
      assert.ok(printed.includes(transition), printed.join("\n"));
    } else {
      assert.deepEqual(printed.slice(2), contents ? [contents] : []);
    }
    if (examine) {
      const [sentence, description] = examine;
      const expected = contents ? [description, contents] : [description];
      assert.deepEqual((await play(sentence)).slice(-expected.length), expected);
    }
  });
}

test("the chest shows what it contains only after it is unlocked", async () => {
  const before = getState();
  assert.deepEqual(await play("take pearl from chest"), ["You take the pearl."]);
  assert.deepEqual(await play("put pearl in chest"), ["You put the pearl in the chest."]);
  assert.deepEqual(getState(), before);
});

test("a consequence does not happen again if its target has another status", async () => {
  const before = getState();
  for (const { input, reply } of [STEPS[1], STEPS[2], STEPS[13]]) {
    assert.deepEqual(await play(input), [reply], input);
  }
  assert.deepEqual(getState(), before);
});

test("a consequence does not happen if the other entity of the action has another status", async () => {
  const before = getState();
  // the goblin was "initial" the first time, and it is "friendly" now
  assert.deepEqual(await play("give coin to goblin"), ["You can't do that."]);
  assert.deepEqual(getState(), before);
});

test("a saved game keeps what the consequences changed", async () => {
  let saved;
  page.on("save-game", (name, contents) => {
    saved = contents;
    return true;
  });
  page.on("load-saved-game", () => saved);
  page.on("terminal-confirm", () => page.send("terminal-confirm-response", true));

  const before = getState();
  await play("save");
  await play("restart");
  assert.deepEqual(getState(), initialState);
  await play("load");
  assert.deepEqual(getState(), before);
});

test(`${FINALE.type}: ${FINALE.input}, which ends the game`, async () => {
  const before = getState();
  const printed = [];
  page.on("terminal-print", (text) => printed.push(text));
  let after;
  // the finale waits for ENTER, and the story is closed at the end
  page.on("terminal-press-enter", () => (after ??= getState()));
  const closed = nextMessage("set-current-view", (view) => view === "start");
  page.send("terminal-input", FINALE.input);
  await closed;

  assert.deepEqual(printed.slice(1, 3), [FINALE.reply, FINALE.text]);
  assert.deepEqual(getChanges(before, after), FINALE.changes);
  assert.ok(printed.includes(FINALE.finale), printed.join("\n"));
  assert.ok(printed.some((text) => /T\sH\sE\s+E\sN\sD/.test(text)));
});
