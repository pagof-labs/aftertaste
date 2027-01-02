// Runs the engine worker in this process, connected to a page-side IPC. Each test file runs in its own process.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const JSZip = require("jszip");

const ROOT = path.join(__dirname, "..");
const STORIES = path.join(ROOT, "resources/brew/stories");

const { setLogLevel, LogLevel } = require("../aftertaste/brew/engine/utils/log");
const { IPCWeb } = require("../aftertaste/core/ipc/ipc-web");

let toWorker;

const worker = {
  postMessage(message) {
    const data = structuredClone(message);
    setImmediate(() => toWorker({ data }));
  },
};

// globals of the worker
globalThis.addEventListener = (type, listener) => {
  if (type === "message") toWorker = listener;
};
globalThis.postMessage = (message) => {
  const data = structuredClone(message);
  setImmediate(() => worker.onmessage({ data }));
};
globalThis.fetch = async (url) => new Response(fs.readFileSync(path.join(ROOT, url)));

// the only script which the worker loads
globalThis.importScripts = (file) => {
  assert.equal(file, "svg-bundle.js");
  require("../aftertaste/svg-renderer.js");
};

const page = new IPCWeb(worker);

/** Resolves with the arguments of the next message on a channel; fails after a while, instead of waiting forever */
function nextMessage(channel, matches = () => true) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`no message on ${channel}`)), 15000);
    const listener = (...args) => {
      if (!matches(...args)) return;
      clearTimeout(timeout);
      page.off(channel, listener);
      resolve(args);
    };
    page.on(channel, listener);
  });
}

async function startEngine() {
  // main.js sets its own log level
  const { log } = console;
  console.log = () => {};
  console.time = console.timeEnd = () => {};
  const started = nextMessage("main-event", (event) => event === "start");
  require("../aftertaste/main.js");
  await started;
  console.log = log;
  setLogLevel(LogLevel.ERROR);
  // otherwise the header of each story takes more than one second. The tests of the pauses enable them again
  page.send("set-pauses", false);
}

/** Only the stories for the tests: the others can change at any time */
const storyFiles = () => fs.readdirSync(STORIES).filter((file) => /^test.*\.zip$/.test(file));

/** The contents of a zip, in the format in which the page sends them */
const readStory = (file) => new Uint8Array(fs.readFileSync(path.join(STORIES, file))).buffer;

/** A copy of a story, after `edit` has changed the contents of its story.json */
async function editStory(data, edit) {
  const zip = await JSZip.loadAsync(data);
  const [file] = zip.file(/\/story\.json$/);
  const content = JSON.parse(await file.async("string"));
  edit(content);
  zip.file(file.name, JSON.stringify(content));
  return zip.generateAsync({ type: "arraybuffer" });
}

const loadInBuilder = (data) => page.invoke("load-memory-zip", data, "builder");

const saveChanges = (...operations) => page.invoke("save-changes", operations);

/** Saves one entity. The response has its id as `savedId` */
async function saveEntity(type, data) {
  const { savedIds, ...response } = await saveChanges({ action: "save", type, data });
  return { ...response, savedId: savedIds[0] };
}

const deleteEntity = (type, id) => saveChanges({ action: "delete", type, id });

const findEntity = async (type, id) => (await page.invoke("fetch-entities", type)).find((row) => row.id === id) ?? null;

/** The id of a status of a location, e.g. ("garden", "initial") */
async function findStatusId(locationName, label) {
  const { id } = (await page.invoke("fetch-entities", "location")).find(({ name }) => name === locationName);
  const statuses = await page.invoke("fetch-entities", "location-status");
  return statuses.find((status) => status.LocationId === id && status.label === label).id;
}

/** Sends an input of the player, and resolves with what is printed after it until the prompt is open again */
async function play(input) {
  const printed = [];
  const listener = (text) => printed.push(text);
  page.on("terminal-print", listener);
  const next = nextMessage("terminal-open-input");
  page.send("terminal-input", input);
  await next;
  page.off("terminal-print", listener);
  return printed.slice(1);
}

/** Answers to the next confirmation */
function answerNext(answer) {
  const listener = () => {
    page.off("terminal-confirm", listener);
    page.send("terminal-confirm-response", answer);
  };
  page.on("terminal-confirm", listener);
}

/** Opens a story in the game, until the first prompt. By default the one which is open in the builder */
async function playStory(data) {
  data ??= await page.invoke("save-story-zip");
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", data);
  await prompt;
}

let playedFile;
const pressEnter = () => page.send("keypress-enter");

/** Plays a story from the beginning, until the first prompt */
async function startGame(file) {
  if (file === playedFile) {
    // faster: the story is not loaded again
    answerNext(true);
    await play("restart");
    return;
  }
  if (!playedFile) page.on("terminal-press-enter", pressEnter);
  playedFile = file;
  await playStory(readStory(file));
}

/** Checks that the foreign key indexes of an ADB dump contain exactly the rows which have those values */
function assertIndexes({ tables }) {
  for (const [table, { by }] of Object.entries(tables)) {
    for (const [column, index] of Object.entries(by)) {
      if (column === "id") continue;
      const expected = {};
      for (const row of Object.values(by.id)) {
        if (row[column] != null) (expected[row[column]] ??= []).push(row.id);
      }
      const actual = Object.fromEntries(Object.entries(index).map(([value, ids]) => [value, ids.toSorted((a, b) => a - b)]));
      assert.deepEqual(actual, expected, `${table}.${column}`);
    }
  }
}

module.exports = {
  page,
  nextMessage,
  startEngine,
  storyFiles,
  readStory,
  editStory,
  loadInBuilder,
  saveChanges,
  saveEntity,
  deleteEntity,
  findEntity,
  findStatusId,
  play,
  answerNext,
  playStory,
  startGame,
  pressEnter,
  assertIndexes,
};
