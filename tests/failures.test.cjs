const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const {
  page,
  nextMessage,
  startEngine,
  readStory,
  loadInBuilder,
  saveChanges,
  saveEntity,
  findStatusId,
} = require("./helper.cjs");
const InputParser = require("../aftertaste/brew/engine/processing/parsing/input-parser");
const { setEnterListener, onKeypressEnter } = require("../aftertaste/core/ui/view-management");
const terminal = require("../aftertaste/brew/ui/terminal");

before(async () => {
  await startEngine();
  // the errors are expected here
  console.error = () => {};
});

async function changedStory(change) {
  const zip = await JSZip.loadAsync(readStory("test.zip"));
  const path = Object.keys(zip.files).find((name) => name.endsWith("/story.json"));
  const content = JSON.parse(await zip.file(path).async("string"));
  zip.file(path, JSON.stringify(change(content)));
  return zip.generateAsync({ type: "arraybuffer" });
}

const INVALID = {
  "a file which is not a zip": async () => new TextEncoder().encode("not a zip").buffer,
  "a story without its data": () => changedStory(({ db, ...others }) => others),
  "a story with broken tables": () => changedStory((content) => ({ ...content, db: { tables: { Thing: { by: { id: { 1: null } } } } } })),
  "a story without an artifact id": () => changedStory((content) => ({ ...content, descriptor: { title: "x" } })),
  "a story with an empty db": () => changedStory((content) => ({ ...content, db: {} })),
};

test("saving without a story is rejected", async () => {
  await assert.rejects(page.invoke("save-story-zip"), /No story is currently loaded/);
});

for (const [name, createZip] of Object.entries(INVALID)) {
  test(`loading ${name} fails, and leaves the open story as it was`, async () => {
    await loadInBuilder(readStory("test.zip"));
    await saveEntity("word", { text: "unsaved", type: null });
    const statusId = await findStatusId("garden", "initial");
    await saveChanges({ action: "set-image", statusId, dataUrl: null });
    const story = await page.invoke("fetch-story");

    await assert.rejects(loadInBuilder(await createZip()));

    assert.deepEqual(await page.invoke("fetch-story"), story);
    assert.ok((await page.invoke("fetch-entities", "word")).some((w) => w.text === "unsaved"));
    const saved = await JSZip.loadAsync(await page.invoke("save-story-zip"));
    assert.equal(saved.file(/images\/garden-initial.svg$/).length, 0);
  });
}

test("the player gets the prompt back when a command fails", async (t) => {
  await loadInBuilder(readStory("test.zip"));
  terminal.inGame = true;
  t.mock.method(InputParser, "parse", async () => { throw new Error("boom"); });
  const message = nextMessage("terminal-print", (text, classes) => classes?.includes("text-danger"));
  const prompt = nextMessage("terminal-open-input");
  page.send("terminal-input", "look");
  await message;
  await prompt;
});

test("a listener can set the next one", async () => {
  const calls = [];
  setEnterListener(() => {
    calls.push(1);
    setEnterListener(() => calls.push(2));
  });
  await onKeypressEnter();
  await onKeypressEnter();
  await onKeypressEnter();
  assert.deepEqual(calls, [1, 2]);
});

test("an error while the story starts is shown to the player", async (t) => {
  t.mock.method(terminal, "prelude", async () => { throw new Error("boom"); });
  const message = nextMessage("terminal-print", (text, classes) => classes?.includes("text-danger"));
  await page.invoke("load-memory-zip", readStory("test.zip"));
  await message;
});
