// "me" and "myself": the main character as the name of a command
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { page, startEngine, loadInBuilder, saveEntity, nextMessage, pressEnter, play } = require("./helper.cjs");
const story = require("../aftertaste/brew/engine/game/story");

const DESCRIPTION = "You are a hero embarking on an epic adventure. The world awaits your exploration.";
let hero;

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", pressEnter);
});

beforeEach(async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  [hero] = await page.invoke("fetch-entities", "character");
});

async function startGame() {
  const zip = await page.invoke("save-story-zip");
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", zip);
  await prompt;
}

test("x me describes the main character, who is not visible, without its name", async () => {
  assert.equal(hero.visible, false);
  await saveEntity("character", { id: hero.id, name: "Lazlo" }); // no text has this name
  await startGame();
  for (const input of ["x me", "examine myself", "X ME"]) {
    assert.deepEqual(await play(input), ["You examine yourself.", DESCRIPTION], input);
  }
  assert.deepEqual(await play("again"), ["You examine yourself.", DESCRIPTION]);
  assert.deepEqual(await play("examine Lazlo"), ["I don't know what you're talking about."]);
});

test("without a description there is a message of the engine", async () => {
  await saveEntity("character-status", { id: hero.StatusId, description: "" });
  await startGame();
  assert.deepEqual(await play("x me"), ["You look the same as ever."]);
});

test("me does not change what it means", async () => {
  await startGame();
  await play("examine can of beer");
  await play("x me");
  assert.deepEqual(await play("take it"), ["You take the can of beer."]);
});

test("the built-in verbs do nothing to the main character", async () => {
  await startGame();
  await play("take can of beer");
  const inputs = ["take me", "drop me", "open me", "give me to me", "give can of beer to me", "put me in can of beer"];
  for (const input of [...inputs, "take can of beer from me"]) {
    assert.deepEqual(await play(input), ["You can't do that."], input);
  }
  assert.equal(story.getMainCharacter().getLocation().name, "start");
});

test("a verb of the author can have consequences on the main character", async () => {
  const { savedId } = await saveEntity("word", { text: "scratch", type: "_1_action" });
  await saveEntity("character-on-character", {
    ActionId: savedId,
    ComplementStatusId: hero.StatusId,
    BeforeStatusId: hero.StatusId,
    afterText: "Ahh.",
  });
  await startGame();
  assert.deepEqual(await play("scratch me"), ["You scratch yourself.", "Ahh."]);
});

/** Names the main character Lazlo, and adds "me" as a synonym, as the stories did before the game knew it */
async function addSynonym(data) {
  await saveEntity("character", { id: hero.id, name: "Lazlo", ...data });
  const { id } = (await page.invoke("fetch-entities", "word")).find(({ text }) => text === "Lazlo");
  await saveEntity("word", { text: "me", type: "name", CanonicalId: id, isCharacter: true });
}

test("the main character is yourself also with a synonym of the story, and with its name", async () => {
  for (const visible of [false, true]) {
    await addSynonym({ visible });
    await startGame();
    assert.deepEqual(await play("x me"), ["You examine yourself.", DESCRIPTION], `visible: ${visible}`);
    assert.deepEqual(await play("take me"), ["You can't do that."]);
    if (!visible) await loadInBuilder(await page.invoke("create-new-story"));
  }
  assert.deepEqual(await play("x lazlo"), ["You examine yourself.", DESCRIPTION]);
  assert.deepEqual(await play("take lazlo"), ["You can't do that."]);
});

test("the name in the replies which the author wrote comes before yourself", async () => {
  await addSynonym({ visible: true });
  await saveEntity("character-status", { id: hero.StatusId, reference: "your tired self" });
  await startGame();
  for (const input of ["x me", "x myself"]) {
    assert.deepEqual(await play(input), ["You examine your tired self.", DESCRIPTION], input);
  }
});

test("a name of the story comes first", async () => {
  await saveEntity("thing", { name: "me", LocationId: hero.LocationId, visible: true });
  await startGame();
  assert.equal((await play("x me"))[0], "You examine the me.");
  assert.equal((await play("x myself"))[0], "You examine yourself.");
});

test("in Japanese", async () => {
  await page.invoke("update-story-descriptor", { locale: "japanese" });
  await startGame();
  for (const input of ["自分を調べる", "私を見る", "わたしを見て"]) {
    assert.deepEqual(await play(input), ["自分を調べました。", DESCRIPTION], input);
  }
  assert.deepEqual(await play("自分を取る"), ["それはできません。"]);
});
