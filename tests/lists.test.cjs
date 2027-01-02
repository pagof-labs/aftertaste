// "take key and lamp": more names for the same verb
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { page, startEngine, loadInBuilder, saveEntity, findEntity, nextMessage, pressEnter, play } = require("./helper.cjs");
const story = require("../aftertaste/brew/engine/game/story");
const knowledge = require("../aftertaste/brew/engine/processing/parsing/knowledge");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");

const FLAGS = { visible: true, takeable: true, droppable: true };
let hero;
let chest;

async function save(type, data) {
  const { savedId } = await saveEntity(type, data);
  return findEntity(type, savedId);
}
const add = (name, LocationId, data) => save("thing", { name, LocationId, ...FLAGS, ...data });
const findWord = async (text) => (await page.invoke("fetch-entities", "word")).find((word) => word.text === text);
const addSynonym = async (text, name) =>
  save("word", { text, type: "name", CanonicalId: (await findWord(name)).id, isThing: true });

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", pressEnter);
});

/** In the start location a key, a lamp, a ring, and a chest with a coin */
beforeEach(async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  [hero] = await page.invoke("fetch-entities", "character");
  for (const name of ["key", "lamp", "ring"]) await add(name, hero.LocationId);
  chest = await add("chest", hero.LocationId, { container: "in", takeable: false });
  await add("coin", chest.ContentsId);
});

async function startGame() {
  const zip = await page.invoke("save-story-zip");
  page.send("set-pauses", false); // the header is printed slowly
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", zip);
  await prompt;
}

const namesIn = (locationId) => Thing.findAllByWhere({ LocationId: locationId }).map(({ name }) => name).sort();
const carried = () => namesIn(hero.InventoryId);
const NOT_UNDERSTOOD = ["I can't understand."];

test("a list is one action, with and, commas or both", async () => {
  await startGame();
  const inputs = ["key and lamp", "key, lamp", "the key,lamp", "key , and the lamp", "KEY AND LAMP"];
  for (const input of inputs) {
    const { turns } = story;
    assert.deepEqual(await play(`take ${input}`), ["You take the key.", "You take the lamp."], input);
    assert.equal(story.turns, turns + 1);
    await play("drop lamp, key");
    assert.deepEqual(carried(), []);
  }
  assert.equal((await play("take key, lamp and ring")).length, 3);
  assert.deepEqual(carried(), ["key", "lamp", "ring"]);
  assert.deepEqual(await play("again"), ["You already own the key."]);
});

test("a list with two names, and with a container", async () => {
  await startGame();
  await play("take key and lamp");
  assert.deepEqual(await play("put key and lamp in chest"), ["You put the key in the chest.", "You put the lamp in the chest."]);
  assert.deepEqual(await play("take coin, key from chest"), ["You take the coin.", "You take the key."]);
  assert.deepEqual(await play("examine key and coin"), ["You examine the key.", "You examine the coin."].flatMap((text) => [text, ""]));
});

test("it stops at the first failure, and what was done takes a turn", async () => {
  await startGame();
  const { turns } = story;
  assert.deepEqual(await play("take key and chest and lamp"), ["You take the key.", "You can't take the chest."]);
  assert.deepEqual([carried(), story.turns], [["key"], turns + 1]);
  assert.deepEqual(await play("take chest and lamp"), ["You can't take the chest."]);
  assert.equal(story.turns, turns + 1);
});

test("an unknown name refuses the whole command", async () => {
  await startGame();
  for (const input of ["take key and moon", "take moon, key"]) {
    assert.deepEqual(await play(input), ["I don't know what you're talking about."], input);
  }
  assert.deepEqual(carried(), []);
});

test("and can be a part of a name, and so can a comma", async () => {
  await add("salt and pepper", hero.LocationId);
  await add("bread, stale", hero.LocationId);
  await startGame();
  assert.deepEqual(await play("take salt and pepper"), ["You take the salt and pepper."]);
  assert.deepEqual(await play("take key and salt and pepper"), ["You take the key.", "You already own the salt and pepper."]);
  assert.deepEqual(await play("take bread, stale"), ["You take the bread, stale."]);
});

test("the questions come before anything is done", async () => {
  await addSynonym("tool", "lamp");
  await addSynonym("tool", "ring");
  await startGame();
  const { turns } = story;
  assert.match((await play("take key and tool"))[0], /^Which one do you mean: the lamp or the ring\?/);
  assert.deepEqual([carried(), story.turns], [[], turns]);
  assert.deepEqual(await play("the ring"), ["You take the key.", "You take the ring."]);
  assert.equal(story.turns, turns + 1);
});

test("the amounts in a list, whose question comes first too", async () => {
  await save("variable", { name: "money", value: 5, itemName: "coins", inventoryText: "{money} gold coins", amounts: { [hero.LocationId]: 3 } });
  await startGame();
  assert.deepEqual(await play("take key and 2 coins"), ["You take the key.", "You take 2 gold coins."]);
  for (const command of ["drop key and coins", "put key and coins in chest"]) {
    assert.deepEqual(await play(command), ["How many?"], command);
    assert.deepEqual(carried(), ["key"]);
    assert.equal((await play("4")).length, 2, command);
    assert.deepEqual(carried(), []);
    await play("take key and coins");
  }
});

test("a question which comes only after a step is about that step", async () => {
  const open = await save("thing-status", { ThingId: chest.id, label: "open", contents: "reachable" });
  await save("thing-status", { id: chest.StatusId, contents: "hidden" });
  const status = { ComplementStatusId: chest.StatusId, BeforeStatusId: chest.StatusId, AfterStatusId: open.id };
  await save("thing-on-thing", { ActionId: (await findWord("open")).id, ...status });
  await addSynonym("metal", "coin");
  await addSynonym("metal", "ring");
  await startGame();
  knowledge.read("a coin"); // otherwise the metal can only be the ring, until the next command
  const { turns } = story;
  const reply = await play("open chest and metal");
  assert.match(reply.at(-1), /^Which one do you mean: the (ring or the coin|coin or the ring)\?/);
  assert.equal(story.turns, turns + 1);
  assert.deepEqual(await play("coin"), ["You can't do that."]);
});

test("what is not a list", async () => {
  await startGame();
  const inputs = ["take key and", "take and key", "look and", "take all and key", "key and lamp", "put key in chest and ring"];
  for (const input of inputs) assert.deepEqual(await play(input), NOT_UNDERSTOOD, input);
  assert.deepEqual(carried(), []);
});

test("in Japanese", async () => {
  const names = { chest: "箱", key: "鍵", lamp: "時計", ring: "指輪", "can of beer": "商人" };
  for (const [name, japanese] of Object.entries(names)) {
    await saveEntity("thing", { id: Thing.findByName(name).id, name: japanese });
  }
  const swap = await save("word", { text: "swap", type: "_2_action" });
  await save("word", { text: "交換する", type: "_2_action", CanonicalId: swap.id });
  await page.invoke("update-story-descriptor", { locale: "japanese" });
  await startGame();
  for (const input of ["鍵と時計を取る", "鍵、時計を取って", "鍵と 時計を 取る"]) {
    const { turns } = story;
    assert.deepEqual(await play(input), ["鍵を手に入れました。", "時計を手に入れました。"], input);
    assert.equal(story.turns, turns + 1);
    await play("鍵と時計を捨てる");
    assert.deepEqual(carried(), []);
  }
  await play("鍵と時計と指輪を取る");
  for (const input of ["鍵と時計を箱に入れる", "箱に鍵と時計を入れる"]) {
    await play(input);
    assert.deepEqual(carried(), ["指輪"], input);
    await play("箱から鍵と時計を取る");
    assert.equal(carried().length, 3);
  }
  // here it is the particle of the second name
  assert.deepEqual(await play("商人と鍵を交換する"), ["それはできません。"]);
});
