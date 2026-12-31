// What a new story contains
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { page, nextMessage, startEngine, loadInBuilder, play } = require("./helper.cjs");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", () => page.send("keypress-enter"));
});

test("a new story has its folders, and a can of beer in the one of the things", async () => {
  const newStory = await page.invoke("create-new-story");
  await loadInBuilder(newStory);
  const folders = await page.invoke("fetch-entities", "entity-folder");
  assert.deepEqual(folders.map(({ path }) => path).sort(), ["characters", "locations", "things"]);
  const beer = Thing.findByName("can of beer");
  assert.equal(beer.folder, "things");
  assert.equal(beer.getLocation().name, "start");

  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", newStory);
  await prompt;
  const description = "A beer can with an image of a mug-shaped face printed on it.";
  assert.ok((await play("examine can of beer")).includes(description));
});
