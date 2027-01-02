// "take all from chest" and "put all in chest"
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { page, startEngine, loadInBuilder, saveEntity, findEntity, nextMessage, pressEnter, play } = require("./helper.cjs");
const story = require("../aftertaste/brew/engine/game/story");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");

const FLAGS = { visible: true, takeable: true, droppable: true };
let hero;
let chest;

async function save(type, data) {
  const { savedId } = await saveEntity(type, data);
  return findEntity(type, savedId);
}
const add = (name, LocationId, data) => save("thing", { name, LocationId, ...FLAGS, ...data });

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", pressEnter);
});

/** In the start location a chest with a lamp and a bag, which has a coin inside. The hero has a ring and a sack */
beforeEach(async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  [hero] = await page.invoke("fetch-entities", "character");
  chest = await add("chest", hero.LocationId, { container: "in", takeable: false });
  await add("lamp", chest.ContentsId);
  const bag = await add("bag", chest.ContentsId, { container: "in" });
  await add("coin", bag.ContentsId);
  await add("ring", hero.InventoryId);
  await add("sack", hero.InventoryId, { container: "in" });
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
const inChest = () => namesIn(chest.ContentsId);
const addMoney = (data) =>
  save("variable", { name: "money", value: 5, itemName: "coins", inventoryText: "{money} gold coins", ...data });

test("take all from: what is directly inside, as one action", async () => {
  await startGame();
  const { turns } = story;
  assert.deepEqual(await play("take all from chest"), ["You take the lamp.", "You take the bag."]);
  assert.deepEqual([carried(), inChest()], [["bag", "lamp", "ring", "sack"], []]);
  assert.equal(story.turns, turns + 1);
  assert.deepEqual(await play("take everything from the chest"), ["There is nothing in the chest."]);
  // also from what is carried
  assert.deepEqual(await play("take all from bag"), ["You take the coin."]);
  assert.equal(story.turns, turns + 2);
});

test("put all: what is directly in the inventory, as one action", async () => {
  await startGame();
  const { turns } = story;
  assert.deepEqual(await play("put all in chest"), ["You put the ring in the chest.", "You put the sack in the chest."]);
  assert.deepEqual([carried(), inChest()], [[], ["bag", "lamp", "ring", "sack"]]);
  assert.equal(story.turns, turns + 1);
  assert.deepEqual(await play("put everything into chest"), ["You have nothing to put there."]);
  assert.equal(story.turns, turns + 1);
});

test("put all: not the container itself, nor what it is in", async () => {
  await startGame();
  assert.deepEqual(await play("put all in sack"), ["You put the ring in the sack."]);
  await play("take bag");
  await play("put bag in sack");
  await play("take lamp");
  assert.deepEqual(await play("put all in bag"), ["You put the lamp in the bag."]);
  assert.deepEqual(carried(), ["sack"]);
});

test("a container which is closed, out of reach, missing or not a container", async () => {
  await save("thing-status", { id: chest.StatusId, contents: "hidden" });
  await startGame();
  assert.deepEqual(await play("take all from chest"), ["You can't take anything from the chest."]);
  assert.deepEqual(await play("put all in chest"), ["You can't put anything in the chest."]);
  assert.deepEqual(await play("take all from ring"), ["You can't do that."]);
  assert.deepEqual(await play("put all in ring"), ["You can't do that."]);
  assert.deepEqual(await play("put all on chest"), ["You can't do that."]);
  assert.deepEqual(await play("take all from moon"), ["I don't know what you're talking about."]);
  assert.deepEqual(carried(), ["ring", "sack"]);
});

test("a glass case, and things which cannot be taken", async () => {
  await save("thing-status", { id: chest.StatusId, contents: "visible" });
  await startGame();
  assert.deepEqual(await play("take all from chest"), ["You can't reach the lamp."]);
  for (const name of ["lamp", "bag"]) Thing.findByName(name).update({ takeable: false });
  assert.deepEqual(await play("take all from chest"), ["You can't take anything from the chest."]);
});

test("the amounts come after the things", async () => {
  await addMoney({ amounts: { [chest.ContentsId]: 10 } });
  await startGame();
  assert.equal((await play("take all from chest")).at(-1), "You take 10 gold coins.");
  assert.equal((await play("put all in chest")).at(-1), "You put 15 gold coins in the chest.");
  for (const name of inChest()) Thing.findByName(name).update({ takeable: false });
  assert.deepEqual(await play("take all from chest"), ["You take 15 gold coins."]);
});

test("the game asks which container only once, and goes on with the answer", async () => {
  const words = await page.invoke("fetch-entities", "word");
  for (const name of ["chest", "bag"]) {
    const { id } = words.find(({ text }) => text === name);
    await saveEntity("word", { text: "box", type: "name", CanonicalId: id, isThing: true });
  }
  await startGame();
  const { turns } = story;
  assert.match((await play("put all in box"))[0], /^Which one do you mean: the chest or the bag\?/);
  assert.deepEqual([carried(), story.turns], [["ring", "sack"], turns]);
  assert.deepEqual(await play("the bag"), ["You put the ring in the bag.", "You put the sack in the bag."]);
  assert.equal(story.turns, turns + 1);
});

test("it stops at the first failure", async () => {
  const ring = Thing.findByName("ring");
  const put = (await page.invoke("fetch-entities", "word")).find(({ text }) => text === "put");
  const possibility = { ActionId: put.id, possible: false, important: true, feedback: "It is sticky." };
  await saveEntity("thing-status-possibility", { StatusId: ring.StatusId, ...possibility });
  await startGame();
  assert.deepEqual(await play("put all in chest"), ["You can't do that.", "It is sticky."]);
  assert.deepEqual(carried(), ["ring", "sack"]);
});

test("the other verbs and prepositions", async () => {
  await startGame();
  const onlySome = ["You can only take, drop or put everything."];
  assert.deepEqual(await play("give all to chest"), onlySome);
  assert.deepEqual(await play("examine all"), onlySome);
  for (const input of ["take all with chest", "examine all from chest", "drop all in chest", "put all", "put all chest"]) {
    assert.deepEqual(await play(input), ["I can't understand."], input);
  }
});

test("in Japanese, in any order", async () => {
  const names = { chest: "箱", lamp: "鍵", bag: "袋", ring: "指輪", sack: "財布" };
  for (const [name, japanese] of Object.entries(names)) {
    await saveEntity("thing", { id: Thing.findByName(name).id, name: japanese });
  }
  await page.invoke("update-story-descriptor", { locale: "japanese" });
  await startGame();
  const TAKES = ["箱から全部取る", "箱から全部を取って", "全部を箱から取る", "全部箱から取る"];
  const PUTS = ["箱に全部入れる", "箱に全部を入れて", "全部を箱に入れる", "全部箱に入れる"];
  for (const [i, take] of TAKES.entries()) {
    await play(take);
    assert.deepEqual([carried().length, inChest().length], [4, 0], take);
    await play(PUTS[i]);
    assert.deepEqual([carried().length, inChest().length], [0, 4], PUTS[i]);
  }
});
