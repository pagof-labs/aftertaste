// The state which the engine sends to the live mode of the builder
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { page, nextMessage, startEngine, startGame, playStory, readStory, play, answerNext, pressEnter } = require("./helper.cjs");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");

before(startEngine);

const states = [];
const results = [];
page.on("game-state", (state) => states.push(state));
page.on("command-result", (result) => results.push(result));

/** Types a command, and returns the state which follows its prompt */
async function step(input) {
  const next = nextMessage("game-state", ({ waitsFor }) => waitsFor === "prompt");
  page.send("terminal-input", input);
  return (await next)[0];
}

const find = ({ entities }, type, name) => entities[type].find((row) => row.name === name);
const HERO = "lazlo";

test("nothing is sent if the game is not watched", async () => {
  await startGame("test.zip");
  await play("look");
  assert.deepEqual([states, results], [[], []]);
});

test("the current state is sent as soon as the game is watched, also with the intro", async () => {
  const first = nextMessage("game-state");
  page.send("watch-game", true);
  const [state] = await first;
  assert.equal(state.waitsFor, "prompt");
  const types = ["character", "character-x-text-group", "location", "thing", "variable"];
  assert.deepEqual(Object.keys(state.entities).sort(), types);
  const hero = find(state, "character", HERO);
  assert.deepEqual(
    state.entities["character-x-text-group"].map(({ CharacterId, TextGroupId }) => [CharacterId, TextGroupId]),
    [[hero.id, 1]]
  );
});

test("the first prompt already has the memory of the intro", async () => {
  const prompt = nextMessage("game-state", ({ waitsFor }) => waitsFor === "prompt");
  await page.invoke("load-memory-zip", readStory("test.zip"));
  const [{ entities }] = await prompt;
  assert.equal(entities["character-x-text-group"].length, 1);
});

test("the state follows the commands, and a restart", async () => {
  const before = await step("look");
  const hero = find(before, "character", HERO);
  const after = await step("take cans of paint");
  const paints = find(after, "thing", "paints");
  assert.equal(paints.LocationId, hero.InventoryId);
  assert.notEqual(paints.StatusId, find(before, "thing", "paints").StatusId);

  answerNext(true);
  const restarted = await step("restart");
  assert.deepEqual(restarted.entities.thing, before.entities.thing);
  assert.deepEqual(restarted.entities.character, before.entities.character);
});

test("each command has one result", async () => {
  const getResult = async (input) => {
    results.length = 0;
    await step(input);
    assert.equal(results.length, 1, input);
    assert.equal(results[0].text, input);
    return results[0].success;
  };
  for (const input of ["look", "inventory", "stats", "memory", "take cans of paint", "drop cans of paint"]) {
    assert.equal(await getResult(input), true, input);
  }
  for (const input of ["xyzzy", "take", "west", "take pencil"]) assert.equal(await getResult(input), false, input);

  // these are done after their first results
  page.on("save-game", () => true);
  assert.equal(await getResult("save"), true);
  page.on("load-saved-game", () => null);
  assert.equal(await getResult("load"), false);
  answerNext(true);
  assert.equal(await getResult("restart"), true);
  answerNext(false);
  assert.equal(await getResult("restart"), false);
});

test("the results have the canonical names of the built-in commands", async () => {
  const getBuiltIn = async (input) => {
    results.length = 0;
    await step(input);
    return results[0].builtIn;
  };
  assert.equal(await getBuiltIn("i"), "inventory");
  assert.equal(await getBuiltIn("open door"), null);
  assert.equal(await getBuiltIn("save"), "save");
  assert.equal(await getBuiltIn("xyzzy"), null);
});

test("the results have what was printed, and the transition", async () => {
  const getResult = async (input) => {
    results.length = 0;
    await step(input);
    return results[0];
  };
  answerNext(true);
  await step("restart");
  const failed = await getResult("take moon");
  assert.deepEqual(
    [failed.answer, failed.feedback, failed.transition],
    ["I don't know what you're talking about.", "", null],
  );
  const taken = await getResult("take cans of paint");
  assert.equal(taken.transition, "that cans of paint can be heavy");
  assert.match(taken.answer, /^You take the cans of paint\. .* You feel encumbered\.$/);
  // without what the engine says
  assert.equal(taken.feedback, "Under one of the cans you spot a small note on paper. You feel encumbered.");
  assert.equal((await getResult("look")).feedback, "");
  // only the first time
  await step("drop cans of paint");
  assert.equal((await getResult("take cans of paint")).transition, null);
  await step("open door");
});

test("the page can restart the game without a confirmation", async () => {
  const opened = await step("look"); // the door is open
  const before = find(opened, "location", "toolshed").StatusId;
  results.length = 0;
  const next = nextMessage("game-state", ({ waitsFor }) => waitsFor === "prompt");
  page.send("restart-game");
  const [state] = await next;
  assert.notEqual(find(state, "location", "toolshed").StatusId, before);
  assert.partialDeepStrictEqual(results, [{ text: "restart", success: true, builtIn: "restart" }]);
});

test("nothing is sent after the game is not watched any more", async () => {
  page.send("watch-game", false);
  states.length = 0;
  results.length = 0;
  await play("look");
  assert.deepEqual([states, results], [[], []]);
});

test("without pauses the texts are all printed without ENTER, except at the end of a finale", async (t) => {
  const lines = [];
  const enters = [];
  page.on("terminal-print", (text) => lines.push(text));
  page.on("terminal-press-enter", () => enters.push(lines.length));
  page.send("set-pauses", false);
  const run = async (input) => {
    lines.length = enters.length = 0;
    await play(input);
    return lines.join("\n");
  };

  // the header, the intro, and the first picture
  const prompt = nextMessage("terminal-open-input");
  const delays = [];
  const { setTimeout } = globalThis;
  t.mock.method(globalThis, "setTimeout", (callback, ms) => {
    delays.push(ms);
    return setTimeout(callback, ms);
  });
  await page.invoke("load-memory-zip", readStory("test.zip"));
  await prompt;
  t.mock.restoreAll();
  // only the animation while the story is loading
  assert.deepEqual(delays.filter((ms) => ms !== 100), []);
  const intro = lines.join("\n");
  assert.match(intro, /emerging from a deep slumber/);
  assert.match(intro, /a dull ache/);

  assert.match(await run("take cans of paint"), /a can can be uncannily heavy/);
  assert.doesNotMatch(intro + lines.join("\n"), /press ENTER/i);
  assert.deepEqual(enters, []);

  // the hero can fly with the hammer, and without the cans
  await run("drop cans of paint");
  await run("open door");
  await run("e");
  const hammer = Thing.findAll().find(({ StatusId }) => StatusId === 2);
  hammer.setLocation(Character.findByName(HERO).getInventory());
  // the game can start again instead of closing
  const enter = nextMessage("terminal-press-enter");
  page.off("terminal-press-enter", pressEnter);
  page.send("terminal-input", "fly north");
  await enter;
  const restarted = nextMessage("terminal-open-input");
  page.send("restart-game");
  await restarted;
  assert.equal(Character.findByName(HERO).getLocation().name, "toolshed");
  await run("open door");
  await run("e");
  Thing.findAll().find(({ StatusId }) => StatusId === 2).setLocation(Character.findByName(HERO).getInventory());

  // ENTER closes the game
  page.send("watch-game", true);
  page.on("terminal-press-enter", () => page.send("keypress-enter"));
  lines.length = enters.length = 0;
  const end = nextMessage("set-current-view", (view) => view === "start");
  page.send("terminal-input", "fly north");
  await end;
  assert.match(lines.join("\n"), /business as usual/);
  assert.partialDeepStrictEqual(results.at(-1), { success: true, transition: null, finale: "the tower finale" });
  assert.doesNotMatch(results.at(-1).answer, /business as usual/);
  assert.equal(enters.length, 1);
  assert.equal(lines.filter((line) => /press ENTER/i.test(line)).length, 1);

  page.send("watch-game", false);
});

test("the Japanese commands have the same canonical names", async () => {
  // the state is sent as soon as the game is watched: before, it would be the one of the previous game
  await playStory(readStory("test_ja.zip"));
  const state = nextMessage("game-state");
  page.send("watch-game", true);
  await state;
  results.length = 0;
  answerNext(true);
  await step("やり直す");
  assert.partialDeepStrictEqual(results, [{ text: "やり直す", success: true, builtIn: "restart" }]);
  page.send("watch-game", false);
});

test("the state has the turns and the chance, for the automatic variables", async () => {
  await playStory(readStory("test.zip"));
  const state = nextMessage("game-state");
  page.send("watch-game", true);
  assert.equal((await state)[0].turns, 0);
  assert.equal((await step("look")).turns, 0);
  const { turns, chance } = await step("take cans of paint");
  assert.equal(turns, 1);
  assert.ok(chance >= 1 && chance <= 60);
  page.send("watch-game", false);
});
