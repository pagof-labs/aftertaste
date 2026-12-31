const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const { page, nextMessage, startEngine, readStory } = require("./helper.cjs");

const MARKUP = '<img src=x onerror="alert(1)"> & <b>bold</b>';
const printed = [];

async function command(text) {
  const next = nextMessage("terminal-open-input");
  const start = printed.length;
  page.send("terminal-input", text);
  await next;
  return printed.slice(start);
}

before(async () => {
  await startEngine();
  page.on("terminal-print", (text) => printed.push(text));
  page.on("terminal-press-enter", () => page.send("keypress-enter"));

  const zip = await JSZip.loadAsync(readStory("test.zip"));
  const [file] = zip.file(/story.json$/);
  const content = JSON.parse(await file.async("string"));
  for (const status of Object.values(content.db.tables.LocationStatus.by.id)) status.description = MARKUP;
  content.db.tables.Text.by.id[1].text = `${MARKUP}\n\n`;
  zip.file(file.name, JSON.stringify(content));

  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", await zip.generateAsync({ type: "arraybuffer" }));
  await prompt;
});

test("the texts of a story are sent as they are written, without the line breaks at the end", async () => {
  assert.ok(printed.includes(MARKUP), "intro");
  assert.ok((await command("look")).some((text) => text.startsWith(MARKUP)), "location");
});

test("the engine adds no markup", async () => {
  for (const text of ["stats", "memory", "memory 1", "inventory", "dump", "look"]) {
    assert.ok((await command(text)).length > 0, text);
  }
  const markup = printed.map((text) => text.replaceAll(MARKUP, "")).filter((text) => /&\w+;|<br|<\/?b>/.test(text));
  assert.deepEqual(markup, []);
});

test("the messages with more lines have line breaks", async () => {
  const [, stats] = await command("stats");
  assert.equal(stats.split("\n").length, 4);
});

test("empty lines are not empty strings, which would have no height", () => {
  assert.ok(printed.includes("\u00a0"));
  assert.ok(!printed.includes(""));
});

test("a location is shown when it is entered, also if its description is the same as the previous one", async () => {
  const pictures = [];
  page.on("show-picture-canvas", () => pictures.push("show"));
  page.on("hide-picture", () => pictures.push("hide"));
  await command("open door");
  pictures.length = 0;
  assert.ok((await command("e")).some((text) => text.startsWith(MARKUP)));
  assert.deepEqual(pictures, ["show"]);
});
