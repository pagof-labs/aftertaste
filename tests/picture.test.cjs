const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { page, startEngine, startGame, play } = require("./helper.cjs");

const messages = [];

before(async () => {
  await startEngine();
  page.on("show-picture-canvas", () => messages.push("show"));
  page.on("hide-picture", () => messages.push("hide"));
});

test("the picture disappears at the next command, unless the location is shown again", async () => {
  await startGame("test.zip");
  assert.equal(messages.at(-1), "show");

  for (const [input, expected] of [
    ["inventory", ["hide"]],
    ["look", ["show"]],
    // without hiding it first, which would flicker
    ["look", ["show"]],
    ["xyzzy", ["hide"]],
    ["look", ["show"]],
    ["take take take", ["hide"]],
    // the description changes
    ["open door", ["show"]],
    ["e", ["show"]],
    ["inventory", ["hide"]],
    ["w", ["show"]],
  ]) {
    messages.length = 0;
    await play(input);
    assert.deepEqual(messages, expected, input);
  }
});
