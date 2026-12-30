const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const { page, nextMessage, startEngine, readStory, play } = require("./helper.cjs");

before(startEngine);

// what the player answers to the confirmations
let answer = true;

test("a story can be played from the intro to the first command, and restarted", async () => {
  const views = [];
  page.on("set-current-view", (view) => views.push(view));
  page.on("terminal-press-enter", () => page.send("keypress-enter"));
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", readStory("test.zip"));
  assert.deepEqual(views, ["terminal"]);
  // the header is printed slowly
  await prompt;

  const command = async (text) => {
    const next = nextMessage("terminal-open-input");
    page.send("terminal-input", text);
    await next;
  };
  await command("look");
  await command("xyzzy");

  page.on("terminal-confirm", () => page.send("terminal-confirm-response", answer));
  const restarted = nextMessage("terminal-print", (text) => /restarted/i.test(text));
  // the picture is drawn after the message: a prompt which opens later would be taken for one of the next test
  const reopened = nextMessage("terminal-open-input");
  page.send("terminal-input", "restart");
  await restarted;
  await reopened;
});

test("a new game starts with empty stats, and a saved one goes on with its own", async () => {
  const command = async (text) => {
    const next = nextMessage("terminal-open-input");
    page.send("terminal-input", text);
    await next;
  };
  let saved;
  page.on("save-game", (name, contents) => {
    saved = contents;
    return true;
  });
  page.on("load-saved-game", () => saved);

  // older files contain the stats of the builder
  const zip = await JSZip.loadAsync(readStory("test.zip"));
  const [file] = zip.file(/story.json$/);
  const content = JSON.parse(await file.async("string"));
  content.stats = { ...content.stats, enteredInputsNumber: 50, totalPlayTime: 1000 };
  zip.file(file.name, JSON.stringify(content));
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", await zip.generateAsync({ type: "arraybuffer" }));
  await prompt;

  await command("save");
  const { stats } = JSON.parse(saved);
  assert.equal(stats.enteredInputsNumber, 1);
  assert.ok(stats.totalPlayTime < 100, `${stats.totalPlayTime} seconds`);

  saved = JSON.stringify({ ...JSON.parse(saved), stats: { ...stats, enteredInputsNumber: 20, totalPlayTime: 500 } });
  await command("load");
  await command("save");
  assert.equal(JSON.parse(saved).stats.enteredInputsNumber, 21);
  assert.ok(JSON.parse(saved).stats.totalPlayTime >= 500);
});

test("the terminal is not opened if the story cannot be loaded", async () => {
  const views = [];
  page.on("set-current-view", (view) => views.push(view));
  await assert.rejects(page.invoke("load-memory-zip", new TextEncoder().encode("not a zip").buffer));
  assert.deepEqual(views, []);
});

test("the prompt is closed during a restart, and opens again if it is refused", async () => {
  const printed = await play("restart");
  assert.ok(printed.includes("Game restarted"));
  assert.match(printed.at(-1), /^You find yourself in a cramped and cluttered toolshed/);

  answer = false;
  assert.equal((await play("restart")).length, 1);
});
