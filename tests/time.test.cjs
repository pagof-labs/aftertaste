// The turns, and the verb which lets them pass
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { page, nextMessage, startEngine, loadInBuilder, saveEntity, play } = require("./helper.cjs");
const { zeroActionConsequences } = require("../aftertaste/brew/engine/adb/entities/zero-action-consequences");
const { CharacterStatusPossibility } = require("../aftertaste/brew/engine/adb/entities/character-status-possibility");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Word } = require("../aftertaste/brew/engine/adb/entities/word");
const story = require("../aftertaste/brew/engine/game/story");

const save = async (type, data) => (await saveEntity(type, data)).savedId;
const waitId = () => Word.findByText("wait").id;

let zip;

async function open(data) {
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", data);
  await prompt;
}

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
  await open(zip);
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

  await open(await page.invoke("save-story-zip"));
  assert.deepEqual(await play("待つ"), ["時間が過ぎていきます。"]);
  assert.equal(story.turns, 1);
});
