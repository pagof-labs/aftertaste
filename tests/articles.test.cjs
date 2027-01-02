// What comes before the names of the things in the lists
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { page, startEngine, loadInBuilder, saveEntity, findEntity, nextMessage, pressEnter, play } = require("./helper.cjs");

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", pressEnter);
});

const THINGS = [
  [{ name: "lamp" }, "a lamp"],
  [{ name: "amulet" }, "an amulet"],
  [{ name: "Urn" }, "an Urn"],
  [{ name: "hour", article: "an" }, "an hour"],
  [{ name: "water", article: "  some " }, "some water"],
  [{ name: "apples", plural: true }, "apples"],
  [{ name: "gloves", plural: true, article: "a  pair of" }, "a pair of gloves"],
  [{ name: "Excalibur", noArticle: true }, "Excalibur"],
  [{ name: "oil", noArticle: true, article: "some" }, "oil"],
];

/** Creates the things in a place of a new story, and plays it */
async function startWithThings({ locale, inChest = false } = {}) {
  await loadInBuilder(await page.invoke("create-new-story"));
  if (locale) await page.invoke("update-story-descriptor", { locale });
  const [hero] = await page.invoke("fetch-entities", "character");
  const flags = { visible: true, takeable: true, droppable: true };
  let LocationId = hero.InventoryId;
  if (inChest) {
    const { savedId } = await saveEntity("thing", { name: "chest", LocationId: hero.LocationId, container: "in", ...flags });
    LocationId = (await findEntity("thing", savedId)).ContentsId;
  }
  for (const [data] of THINGS) await saveEntity("thing", { ...data, LocationId, ...flags });
  const zip = await page.invoke("save-story-zip");
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", zip.data ?? zip);
  await prompt;
}

const LIST = THINGS.map(([, text]) => text).join(", ");

test("the article is automatic, unless the author writes another one or none", async () => {
  await startWithThings();
  assert.deepEqual(await play("inventory"), [`You currently own: ${LIST}.`]);
  // the other replies do not use it
  assert.deepEqual(await play("drop water"), ["You drop the water."]);
  assert.match((await play("look")).join("\n"), /You see: [^\n]*some water/);
});

test("the contents of a container have the same articles", async () => {
  await startWithThings({ inChest: true });
  assert.equal((await play("examine chest")).at(-1), `In the chest: ${LIST}.`);
});

test("in Japanese only the article of the author is used, without a space", async () => {
  await startWithThings({ locale: "japanese" });
  const [reply] = await play("持ち物");
  for (const text of ["lamp、amulet、", "、somewater、", "、Excalibur、"]) assert.ok(reply.includes(text), reply);
});
