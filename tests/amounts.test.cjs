// The variables which can be taken, dropped, put and given
const { test, before, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  page,
  startEngine,
  loadInBuilder,
  assertIndexes,
  saveChanges,
  saveEntity,
  deleteEntity,
  findEntity,
  nextMessage,
  play,
} = require("./helper.cjs");
const { ADB } = require("../aftertaste/adb/adb");
const { consequenceTypes, RECEIVE_VERBS } = require("../aftertaste/brew/engine/adb/consequence-types");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Variable } = require("../aftertaste/brew/engine/adb/entities/variable");
const { Word } = require("../aftertaste/brew/engine/adb/entities/word");

const all = (type) => page.invoke("fetch-entities", type);

/** Saves an entity, and returns its row */
async function save(type, data) {
  const { savedId } = await saveEntity(type, data);
  return findEntity(type, savedId);
}

const COINS = {
  name: "money",
  itemName: "coins",
  itemSingular: "coin",
  inventoryText: "{money} gold coins",
  oneText: "a gold coin",
};

let hero, room, chest, purse, merchant, money;

/** In the start location, 7 coins, a chest with 10 and a merchant. The hero carries 3 coins, and a purse with 20 */
beforeEach(async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  hero = (await all("character")).find(({ name }) => name === "hero");
  room = await findEntity("location", hero.LocationId);
  const flags = { visible: true, takeable: true, droppable: true };
  chest = await save("thing", { name: "chest", LocationId: room.id, ...flags, takeable: false, container: "in" });
  purse = await save("thing", { name: "purse", LocationId: hero.InventoryId, ...flags, container: "in" });
  merchant = await save("character", { name: "merchant", LocationId: room.id, visible: true });
  await save("character-status", { id: merchant.StatusId, reference: "merchant", presence: "The merchant", brief: "Busy." });
  const amounts = { [room.id]: 7, [chest.ContentsId]: 10, [purse.ContentsId]: 20 };
  money = await save("variable", { ...COINS, value: 3, amounts });
});

before(startEngine);
afterEach(() => assertIndexes(ADB.dump()));

/** Plays the story which was prepared in the builder, from its beginning */
async function startGame() {
  const zip = await page.invoke("save-story-zip");
  const pressEnter = () => page.send("keypress-enter");
  page.on("terminal-press-enter", pressEnter);
  page.send("set-pauses", false); // the header is printed slowly
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", zip);
  await prompt;
  page.off("terminal-press-enter", pressEnter);
}

/** [carried, in the room, in the chest, in the purse, of the merchant] */
const getAmounts = () => {
  const { value, amounts } = Variable.findByName("money");
  return [value, ...[room.id, chest.ContentsId, purse.ContentsId, merchant.InventoryId].map((id) => amounts[id] ?? 0)];
};

const wordId = (text) => Word.findByText(text).id;
const saveWith = (type, data) => save(type, { afterText: "Thank you.", GivenVariableId: money.id, ...data });

/** What the merchant does when it is paid: it likes the hero, if the amount is enough */
async function addReceive(data) {
  const happy = await save("character-status", { CharacterId: merchant.id, label: "happy" });
  return saveWith("receive-character-on-character", {
    ActionId: wordId("give"),
    StatusId: merchant.StatusId,
    BeforeStatusId: merchant.StatusId,
    AfterStatusId: happy.id,
    ...data,
  });
}

test("the amounts are described where they are", async () => {
  await startGame();
  const lines = (await play("look")).join("\n").split("\n");
  assert.ok(lines.some((line) => /^You see: .*7 gold coins\.$/.test(line)), lines.join("\n"));
  assert.ok(lines.includes("In the chest: 10 gold coins."));
  assert.match((await play("inventory")).join("\n"), /a purse, 3 gold coins\.\nIn the purse: 20 gold coins\./);
  assert.deepEqual(await play("examine coins"), ["You examine the coins.", "7 gold coins", "10 gold coins", "3 gold coins", "20 gold coins"]);
});

test("take: all of them, some, one, or from a container", async () => {
  await startGame();
  assert.deepEqual(await play("take 2 coins"), ["You take 2 gold coins."]);
  assert.deepEqual(getAmounts(), [5, 5, 10, 20, 0]);
  assert.deepEqual(await play("take coin"), ["You take a gold coin."]);
  assert.deepEqual(await play("take 4 coins from the chest"), ["You take 4 gold coins."]);
  assert.deepEqual(getAmounts(), [10, 4, 6, 20, 0]);
  // those in the purse are already carried
  assert.deepEqual(await play("take 11 coins"), ["There are not that many."]);
  assert.deepEqual(await play("take coins"), ["You take 10 gold coins."]);
  assert.deepEqual(getAmounts(), [20, 0, 0, 20, 0]);
  assert.deepEqual(await play("take all the coins from purse"), ["You take 20 gold coins."]);
  assert.deepEqual(await play("take coins"), ["You already own the coins."]);
  assert.deepEqual(await play("take coins from chest"), ["You can't see any coins in the chest."]);
});

test("drop: a number, or the game asks how many", async () => {
  await startGame();
  assert.deepEqual(await play("drop 2 coins"), ["You drop 2 gold coins."]);
  assert.deepEqual(getAmounts(), [1, 9, 10, 20, 0]);
  assert.deepEqual(await play("drop coins"), ["How many?"]);
  assert.deepEqual(await play("30"), ["You do not have that many."]);
  assert.deepEqual(await play("drop coins"), ["How many?"]);
  // the last one, and then from the purse
  assert.deepEqual(await play("5"), ["You drop 5 gold coins."]);
  assert.deepEqual(getAmounts(), [0, 14, 10, 16, 0]);
  assert.deepEqual(await play("again"), ["You drop 5 gold coins."]);
  await play("drop coins");
  assert.deepEqual(await play("all"), ["You drop 11 gold coins."]);
  assert.deepEqual(await play("drop coins"), ["You do not possess the coins."]);
  assert.deepEqual(getAmounts(), [0, 30, 10, 0, 0]);
  await play("take coin");
  assert.deepEqual(await play("drop coins"), ["You drop a gold coin."]);
  // a command is not an answer
  await play("take 3 coins");
  await play("drop coins");
  assert.match((await play("inventory")).join("\n"), /3 gold coins/);
  assert.deepEqual(await play("5"), ["I can't understand."]);
});

test("take all and drop all: only what is directly here", async () => {
  await startGame();
  assert.deepEqual(await play("take all"), ["You take the can of beer.", "You take 7 gold coins."]);
  assert.deepEqual(getAmounts(), [10, 0, 10, 20, 0]);
  assert.equal((await play("drop all")).at(-1), "You drop 10 gold coins.");
  assert.deepEqual(getAmounts(), [0, 10, 10, 20, 0]);
  // "them" does not remember from where
  assert.deepEqual(await play("take 2 of them"), ["I can't understand."]);
  assert.deepEqual(await play("take 2 them"), ["You take 2 gold coins."]);
});

test("a debt and things cannot be counted", async () => {
  await save("variable", { id: money.id, value: -5, amounts: {} });
  await startGame();
  await play("take can of beer");
  assert.deepEqual(await play("drop coins"), ["I don't know what you're talking about."]);
  assert.deepEqual(await play("drop 2 can of beer"), ["The can of beer can't be counted."]);
  assert.deepEqual(await play("drop 1 can of beer"), ["You drop the can of beer."]);
});

test("put: in an open container, also if it is carried", async () => {
  await startGame();
  assert.deepEqual(await play("put 2 coins in chest"), ["You put 2 gold coins in the chest."]);
  assert.deepEqual(getAmounts(), [1, 7, 12, 20, 0]);
  assert.deepEqual(await play("put coins in purse"), ["You put a gold coin in the purse."]);
  assert.deepEqual(getAmounts(), [0, 7, 12, 21, 0]);
  assert.deepEqual(await play("put coins in purse"), ["The coins are already there."]);
  assert.deepEqual(await play("put coins on chest"), ["You can't do that."]);
  assert.deepEqual(await play("put coins in can of beer"), ["You can't do that."]);
  Thing.findByName("chest").getStatus().update({ contents: "hidden" });
  assert.deepEqual(await play("put 1 coin in chest"), ["You can't put anything in the chest."]);
  Thing.findByName("chest").getStatus().update({ contents: "visible" });
  await play("take coins");
  assert.deepEqual(await play("take coins from chest"), ["You can't reach the coins."]);
});

test("other verbs cannot do anything with them", async () => {
  await startGame();
  for (const input of ["open coins", "close coins", "put chest in coins", "put can of beer in coins", "give 2 coins to merchant"]) {
    const before = getAmounts();
    const [reply] = await play(input);
    assert.match(reply, /^You (can't do that|do not possess the)/, input);
    assert.deepEqual(getAmounts(), before);
  }
});

test("what was never seen is unknown, and a thing can have the same synonym", async () => {
  await save("variable", { id: money.id, value: 0, amounts: { [chest.ContentsId]: 5 } });
  await save("thing-status", { id: chest.StatusId, contents: "hidden" });
  await save("thing", { name: "medal", LocationId: room.id, visible: true, takeable: true });
  await save("word", { text: "gold", type: "name", isThing: true, CanonicalId: Word.findNameWord("medal", "thing").id });
  await save("word", { text: "gold", type: "name", isVariable: true, CanonicalId: Word.findNameWord("coins", "variable").id });
  await startGame();
  assert.deepEqual(await play("take coins"), ["I don't know what you're talking about."]);
  Thing.findByName("chest").getStatus().update({ contents: "reachable" });
  await play("look");
  assert.deepEqual(await play("take gold"), ["Which one do you mean: the coins or the medal?"]);
  assert.deepEqual(await play("coins"), ["You take 5 gold coins."]);
});

test("a saved game has the amounts, by name", async () => {
  let saved;
  const onSave = (name, contents) => {
    saved = contents;
    return true;
  };
  const onLoad = () => saved;
  const onConfirm = () => page.send("terminal-confirm-response", true);
  page.on("save-game", onSave);
  page.on("load-saved-game", onLoad);
  page.on("terminal-confirm", onConfirm);
  await startGame();
  await play("put 2 coins in chest");
  await play("save");
  assert.deepEqual(JSON.parse(saved).deltas.Variable.money.amounts, { [room.name]: 7, "chest contents": 12, "purse contents": 20 });
  await play("restart");
  assert.deepEqual(getAmounts(), [3, 7, 10, 20, 0]);
  await play("load");
  assert.deepEqual(getAmounts(), [1, 7, 12, 20, 0]);
  page.off("save-game", onSave);
  page.off("load-saved-game", onLoad);
  page.off("terminal-confirm", onConfirm);
});

test("in Japanese", async () => {
  const { i18n } = require("../aftertaste/core/i18n");
  const story = require("../aftertaste/brew/engine/game/story");
  story.locale = story.descriptor.locale = "japanese";
  i18n.combinedLocale = "japanese";
  require("../aftertaste/brew/engine/archiving/loader/reserved-words").load();
  try {
    await save("variable", { id: money.id, itemName: "コイン", itemSingular: "", oneText: "", inventoryText: "コイン{money}枚" });
    await save("thing", { id: chest.id, name: "箱" });
    await save("character", { id: merchant.id, name: "商人" });
    await save("character-status", { id: merchant.StatusId, reference: "商人", presence: "商人" });
    await addReceive({ afterText: "ありがとう。" });
    await startGame();
    for (const input of ["コインを2枚取る", "2枚のコインを取って", "コインを2取る"]) {
      assert.deepEqual(await play(input), ["コイン2枚を手に入れました。"], input);
    }
    assert.deepEqual(getAmounts(), [9, 1, 10, 20, 0]);
    assert.deepEqual(await play("コインを捨てる"), ["いくつ？"]);
    assert.deepEqual(await play("3枚"), ["コイン3枚を手放しました。"]);
    await play("箱にコインを2枚入れる");
    assert.deepEqual(getAmounts(), [4, 4, 12, 20, 0]);
    await play("箱からコインを全部取る");
    assert.deepEqual(getAmounts(), [16, 4, 0, 20, 0]);
    assert.equal((await play("商人にコインを5枚渡す")).at(-1), "ありがとう。");
    assert.deepEqual(getAmounts(), [11, 4, 0, 20, 5]);
  } finally {
    i18n.combinedLocale = "ascii";
  }
});

// saving /////////////////////////////////////////////////////////////////////////////////////////

test("the words follow the name and the singular", async () => {
  const texts = async () => (await all("word")).filter(({ isVariable }) => isVariable).map(({ text }) => text);
  assert.deepEqual(await texts(), ["coins", "coin"]);
  await save("variable", { id: money.id, itemName: "pieces.of eight", itemSingular: "piece" });
  assert.deepEqual(await texts(), ["pieces of eight", "piece"]);
  await save("variable", { id: money.id, name: "gold" });
  const { inventoryText, itemName } = await findEntity("variable", money.id);
  assert.deepEqual([inventoryText, itemName], ["{gold} gold coins", "pieces of eight"]);
  await page.invoke("undo");
  await page.invoke("undo");
  assert.deepEqual(await texts(), ["coins", "coin"]);
  await save("variable", { id: money.id, itemName: null });
  const row = await findEntity("variable", money.id);
  assert.deepEqual([row.itemSingular, row.oneText, row.amounts, await texts()], [null, null, null, []]);
  await page.invoke("undo");
  await deleteEntity("variable", money.id);
  assert.deepEqual(await texts(), []);
});

test("what cannot be saved", async () => {
  const score = (await all("variable")).find(({ name }) => name === "score");
  for (const [data, error] of [
    [{ id: score.id, itemName: "points", inventoryText: "{score} points" }, /cannot be taken/],
    [{ id: money.id, inventoryText: "" }, /text in the inventory is missing/],
    [{ name: "gems", itemName: "Coins", inventoryText: "x" }, /another variable/],
    [{ id: money.id, amounts: { [room.id]: -1 } }, /at least 0/],
    [{ id: money.id, amounts: { 9999: 1 } }, /9999 not found/],
  ]) {
    await assert.rejects(save("variable", data), error);
  }
  await assert.rejects(deleteEntity("thing", chest.id), /"chest" is not empty: it contains "money"/);
});

test("a deleted location takes its amounts away, unless a consequence changes them", async () => {
  const cave = await save("location", { name: "cave" });
  await save("variable", { id: money.id, amounts: { [cave.id]: 4, [room.id]: 2 } });
  const change = await save("thing-on-variable", {
    ActionId: wordId("open"),
    ComplementStatusId: chest.StatusId,
    VariableId: money.id,
    LocationId: cave.id,
    operator: "+",
    value: 1,
  });
  await assert.rejects(deleteEntity("location", cave.id), /"cave" is used by a consequence of "chest"/);
  await saveChanges(
    { action: "delete", type: "location", id: cave.id },
    { action: "delete", type: "thing-on-variable", id: change.id },
  );
  assert.deepEqual((await findEntity("variable", money.id)).amounts, { [room.id]: 2 });
});

test("a consequence changes the amount in a location", async () => {
  const data = { ActionId: wordId("open"), ComplementStatusId: chest.StatusId, VariableId: money.id };
  await save("thing-on-variable", { ...data, LocationId: room.id, operator: "-", value: 100 });
  await save("thing-on-variable", { ...data, LocationId: hero.InventoryId, operator: "+", value: 1 });
  await save("thing-on-variable", { ...data, operator: "+", value: 1 });
  await startGame();
  await play("open chest");
  assert.deepEqual(getAmounts(), [5, 0, 10, 20, 0]);
});

// what is received ///////////////////////////////////////////////////////////////////////////////

test("a character receives an amount only if it is enough", async () => {
  await addReceive({ conditions: [{ type: "given", operator: ">=", value: 3 }], otherwiseText: "It costs 3 coins." });
  await startGame();
  const isHappy = () => Character.findByName("merchant").getStatus().label === "happy";
  assert.deepEqual(await play("give 2 coins to merchant"), ["It costs 3 coins."]);
  assert.deepEqual([getAmounts(), isHappy()], [[3, 7, 10, 20, 0], false]);
  assert.deepEqual(await play("give 100 coins to merchant"), ["You do not have that many."]);
  assert.deepEqual(await play("give coins to merchant"), ["How many?"]);
  assert.deepEqual(await play("3"), ["You give 3 gold coins to merchant.", "Thank you."]);
  assert.deepEqual([getAmounts(), isHappy()], [[0, 7, 10, 20, 3], true]);
});

test("the verbs of the author may not require the amount to be carried, but it is the one which moves", async () => {
  await addReceive();
  for (const text of ["give", "put"]) Word.findByText(text).update({ complementPosition: null });
  await save("thing-status", { id: purse.StatusId, contents: "visible" });
  await startGame();
  await play("give 1 coin to merchant");
  await play("put 1 coin in chest");
  assert.deepEqual(getAmounts(), [1, 7, 11, 20, 1]);
  await play("drop coins");
  assert.deepEqual(await play("put 1 coin in chest"), ["You can't reach the coins."]);
  assert.deepEqual(getAmounts(), [0, 8, 11, 20, 1]);
});

test("a status inherits what happens with what is received, or negates it", async () => {
  await addReceive({ BeforeStatusId: merchant.StatusId });
  const busy = await save("character-status", { CharacterId: merchant.id, label: "busy" });
  await save("character", { id: merchant.id, StatusId: busy.id });
  const zip = await page.invoke("save-story-zip");
  await startGame();
  assert.equal((await play("give 1 coin to merchant")).at(-1), "Thank you.");
  assert.equal(getAmounts()[4], 1);

  await loadInBuilder(zip);
  await saveWith("receive-character-on-character", {
    ActionId: wordId("give"),
    StatusId: busy.id,
    BeforeStatusId: busy.id,
    negated: true,
  });
  await startGame();
  assert.deepEqual(await play("give 1 coin to merchant"), ["You can't do that."]);
});

for (const { type, owner, target } of consequenceTypes.filter(({ isReceive }) => isReceive)) {
  test(`${type} happens in the game`, async () => {
    const receiver = { thing: chest, character: merchant }[owner];
    const targets = { thing: chest, location: room, character: merchant };
    const data = { ActionId: wordId(RECEIVE_VERBS[owner]), StatusId: receiver.StatusId };
    if (target === "variable") {
      Object.assign(data, { VariableId: money.id, operator: "+", value: 10 });
    } else {
      const ownerColumn = { thing: "ThingId", location: "LocationId", character: "CharacterId" }[target];
      const changed = await save(`${target}-status`, { [ownerColumn]: targets[target].id, label: "changed" });
      Object.assign(data, { BeforeStatusId: targets[target].StatusId, AfterStatusId: changed.id });
    }
    await saveWith(type, data);
    await assert.rejects(deleteEntity("variable", money.id), /is used by a consequence/);
    await startGame();
    const printed = await play(owner === "thing" ? "put 2 coins in chest" : "give 2 coins to merchant");
    assert.equal(printed[1], "Thank you.");
    if (target === "variable") {
      assert.equal(getAmounts()[0], 11);
    } else {
      const repo = { thing: Thing, location: Location, character: Character }[target];
      assert.equal(repo.findById(targets[target].id).getStatus().label, "changed");
    }
  });
}

test("the amount received is a condition only of who receives it", async () => {
  await assert.rejects(
    save("thing-on-thing", {
      ActionId: wordId("open"),
      ComplementStatusId: chest.StatusId,
      BeforeStatusId: chest.StatusId,
      conditions: [{ type: "given", operator: ">", value: 1 }],
    }),
    /only what is received/,
  );
});

test("change texts: an amount which is given is not counted, and neither is a change in another place", async () => {
  await save("variable", { id: money.id, increaseText: "+{money:change}", decreaseText: "-{money:change}" });
  const change = { ActionId: wordId("give"), StatusId: merchant.StatusId, VariableId: money.id, operator: "+" };
  await saveWith("receive-character-on-variable", { ...change, value: 4, LocationId: room.id, afterText: "Some fall." });
  await startGame();
  assert.deepEqual(await play("take 2 coins"), ["You take 2 gold coins."]);
  assert.deepEqual((await play("give 2 coins to merchant")).slice(1), ["Some fall."]);

  await loadInBuilder(await page.invoke("save-story-zip"));
  await saveWith("receive-character-on-variable", { ...change, value: 1, afterText: "A coin back." });
  await startGame();
  assert.deepEqual((await play("give 2 coins to merchant")).slice(1), ["Some fall.", "A coin back.", "+1"]);
});
