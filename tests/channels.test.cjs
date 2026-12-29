// The channels are only strings: checks that both sides use the same ones
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const page = read("web/main/main-worker.js");
const engine = fs
  .readdirSync(path.join(ROOT, "aftertaste"), { recursive: true })
  .filter((file) => file.endsWith(".js"))
  .map((file) => read(path.join("aftertaste", file)))
  .join("\n");

function channels(source, functions) {
  const calls = source.matchAll(new RegExp(`\\b(?:${functions})\\(\\s*"([a-z-]+)"`, "g"));
  return [...new Set([...calls].map(([, channel]) => channel))].sort();
}

test("each call of the page has a handler in the engine, and the other way round", () => {
  const calls = channels(page, "ipcWeb\\.send|ipcWeb\\.invoke");
  assert.ok(calls.length > 10);
  assert.deepEqual(calls, channels(engine, "ipcMain\\.on|onStory"));
});

test("each message of the engine has a listener in the page, and the other way round", () => {
  const messages = channels(engine, "sendToWeb|invokeWeb");
  assert.ok(messages.length > 10);
  assert.deepEqual(messages, channels(page, "ipcWeb\\.on"));
});
