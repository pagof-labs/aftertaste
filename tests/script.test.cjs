// The game scripts of the builder: their text, and how they run
const { test, before } = require("node:test");
const assert = require("node:assert/strict");

const SCRIPTS = "../web/builder/core/script";
let parseScript, findEnd, normalizeText, createLineMover, isSameText, describeResult, ScriptRunner;
before(async () => {
  // the runes of Svelte: here nothing must react
  globalThis.$state = Object.assign((value) => value, { raw: (value) => value });
  ({ parseScript, findEnd, normalizeText, createLineMover, isSameText, describeResult } = await import(`${SCRIPTS}/game-script.js`));
  ({ ScriptRunner } = await import(`${SCRIPTS}/script-runner.svelte.js`));
});

test("a script has a command for each line, without the comments and the empty lines", () => {
  assert.deepEqual(parseScript("# exiting home\nopen door\n\n  e  \n   # a comment\ntake key"), [
    { line: 2, command: "open door" },
    { line: 4, command: "e" },
    { line: 6, command: "take key" },
  ]);
  assert.deepEqual(parseScript("# nothing\n\n"), []);
});

test("a comment can follow a command", () => {
  assert.deepEqual(parseScript("open door # let's see\n  # no\ne#x"), [
    { line: 1, command: "open door" },
    { line: 3, command: "e" },
  ]);
});

test("a script can come from another editor", () => {
  assert.deepEqual(parseScript("\uFEFFlook\r\n\r\neast\r\n"), [
    { line: 1, command: "look" },
    { line: 3, command: "east" },
  ]);
});

test("the end of a script is the first blank line under it, which is added if it is missing", () => {
  assert.deepEqual(findEnd(""), { line: 1, text: "" });
  assert.deepEqual(findEnd("look"), { line: 2, text: "look\n" });
  assert.deepEqual(findEnd("look\n"), { line: 2, text: "look\n" });
  assert.deepEqual(findEnd("look\n\n# end\n\n\n"), { line: 4, text: "look\n\n# end\n\n\n" });
  assert.equal(isSameText("look", "look\n"), true);
  assert.equal(isSameText("look", "look\ne\n"), false);
  assert.equal(normalizeText("\uFEFFlook\r\ne\r"), "look\ne\n");
});

test("the marks follow their lines while the text is edited", () => {
  const move = (before, after) => before.split("\n").map((_, index) => createLineMover(before, after)(index + 1));
  const kept = (line) => ({ line, isKept: true });
  assert.deepEqual(move("a\nb\nc", "a\nx\nb\nc"), [kept(1), kept(3), kept(4)]);
  assert.deepEqual(move("a\nb\nc", "a\nc"), [kept(1), { line: 2, isKept: false }, kept(2)]);
  assert.deepEqual(move("a\nb\nc", "a\nbb\nc"), [kept(1), kept(2), kept(3)]);
});

/** A runner whose game executes everything, except the commands with "moon", and waits for ENTER after "die" */
function createGame(text, breakpoints) {
  const sent = [];
  const answer = (command, isScript, builtIn = null) => {
    runner.handleResult({ text: command, success: !command.includes("moon"), builtIn, isScript });
    runner.handleState(command === "die" ? "enter" : "prompt");
  };
  const runner = new ScriptRunner({ text, breakpoints }, (message) => sent.push(message));
  runner.handleState("prompt");
  return {
    runner,
    sent,
    type: (command, builtIn) => answer(command, false, builtIn),
    /** Answers until nothing is sent */
    play() {
      const commands = [];
      while (sent.length > 0) {
        const { type, text: command } = sent.shift();
        if (type === "restart") answer("restart", false, "restart");
        else commands.push(command) && answer(command, true);
      }
      return commands;
    },
  };
}

test("a script stops at a failure, at a breakpoint and at its end", () => {
  const { runner, play } = createGame("# start\nlook\ntake moon\ne\nw", [5]);
  assert.equal(runner.position, 2);
  runner.step();
  assert.deepEqual(play(), ["look"]);
  runner.run();
  assert.deepEqual(play(), ["take moon"]);
  assert.deepEqual([runner.done, runner.failed, runner.position], [[2], [3], 4]);
  runner.run();
  assert.deepEqual(play(), ["e"]);
  runner.run();
  assert.deepEqual(play(), ["w"]);
  assert.equal(runner.text, "# start\nlook\ntake moon\ne\nw\n");
  assert.deepEqual([runner.position, runner.canStart, runner.next], [6, false, null]);
  // something new to run
  runner.edit("# start\nlook\ntake moon\ne\nw\ns");
  assert.deepEqual([runner.position, runner.canStart], [6, true]);
});

test("the typed commands are inserted at the run position, except those which failed or need a file", () => {
  const { runner, type, play } = createGame("look\ne\ntake moon", [2, 3]);
  runner.step();
  play();
  type("open door");
  type("eat moon");
  type("save", "save");
  type("i", "inventory");
  assert.equal(runner.text, "look\nopen door\ni\ne\ntake moon\n".trimEnd());
  assert.deepEqual([runner.done, runner.breakpoints, runner.next.command], [[1, 2, 3], [4, 5], "e"]);
  runner.breakpoints = [];
  runner.run();
  assert.deepEqual(play(), ["e", "take moon"]);
  assert.deepEqual(runner.failed, [5]);
  // after the end
  type("w");
  type("s");
  assert.equal(runner.text, "look\nopen door\ni\ne\ntake moon\nw\ns\n");
  assert.equal(runner.position, 8);

  const empty = createGame("");
  empty.type("look");
  assert.deepEqual([empty.runner.text, empty.runner.position], ["look\n", 2]);
});

test("a restart goes back to the first command, also from a finale", () => {
  const { runner, type, play } = createGame("look\ndie\ne");
  runner.run();
  assert.deepEqual(play(), ["look", "die"]);
  // the last ENTER would close the game
  assert.deepEqual([runner.mode, runner.canStart, runner.next.command], [null, false, "e"]);
  runner.restart();
  play();
  assert.deepEqual([runner.position, runner.done, runner.canStart], [1, [], true]);
  runner.step();
  play();
  type("restart", "restart");
  assert.deepEqual([runner.position, runner.done, runner.text], [1, [], "look\ndie\ne"]);
});

test("a restart waits for the command which is being executed", () => {
  const { runner, sent, play } = createGame("look\ne\nw");
  runner.run();
  runner.restart();
  assert.equal(sent.length, 1);
  assert.deepEqual(play(), ["look"]);
  assert.deepEqual([runner.position, runner.mode], [1, null]);
});

test("a command which the game refused is sent again, after the one which the user typed", () => {
  const { runner, sent, type, play } = createGame("look\ne");
  runner.step();
  sent.length = 0;
  runner.handleRefused();
  type("w");
  assert.deepEqual(play(), ["look"]);
  assert.equal(runner.text, "w\nlook\ne");
  assert.deepEqual(runner.done, [1, 2]);
});

test("the feedback and the transitions become comments, which replace those of their lines", () => {
  const sent = [];
  const runner = new ScriptRunner({ text: "look # mine\ntake moon # mine\n  e # mine", breakpoints: [] }, (message) => sent.push(message));
  const answer = (result) => {
    runner.handleResult({ builtIn: null, answer: "", feedback: "", transition: null, isScript: true, ...result });
    runner.handleState("prompt");
  };
  runner.handleState("prompt");
  runner.step();
  assert.deepEqual(sent, [{ type: "command", text: "look" }]);
  answer({ success: true, answer: "You are here." });
  runner.step();
  answer({ success: false, answer: "Which moon? There is none." });
  runner.step();
  answer({ success: true, answer: "You go east. It is cold.", feedback: "It is cold.", transition: "the dream" });
  answer({ text: "sleep", success: true, transition: "the night", isScript: false });
  assert.equal(
    runner.text,
    "look # mine\ntake moon # feedback: Which moon? There is none.\n  e # feedback: It is cold. # transition: the dream\nsleep # transition: the night\n",
  );
  assert.deepEqual([runner.done, runner.failed, runner.position], [[1, 3, 4], [2], 5]);
});

test("the feedback of an old failure is removed when the command works", () => {
  const text = "look # feedback: No.\ne # my feedback: good\nw # transition: the dream\ns # feedback: No. # transition: the night";
  const { runner, play } = createGame(text);
  runner.run();
  play();
  assert.equal(runner.text, "look\ne # my feedback: good\nw # transition: the dream\ns # transition: the night\n");
});

test("a failure has the answer of the engine only without a feedback of the author", () => {
  const failure = { success: false, answer: "You can't do that. You have no wings.", transition: null, finale: null };
  const describe = (result) => describeResult("fly # up", { ...failure, ...result });
  assert.equal(describe({ feedback: "You have no wings." }), "fly # feedback: You have no wings.");
  assert.equal(describe({ feedback: "" }), "fly # feedback: You can't do that. You have no wings.");
  assert.equal(describe({ feedback: "", success: true }), "fly # up");
  assert.equal(describe({ feedback: "", success: true, finale: "the end" }), "fly # finale: the end");
});

test("the comments end at column 200, and the feedback is truncated before the names", () => {
  const result = { success: true, answer: "", feedback: "Some words. ".repeat(20).trim(), transition: null, finale: null };
  const alone = describeResult("  take key", result);
  assert.ok(alone.length <= 200 && alone.length > 190, alone);
  assert.match(alone, /^ {2}take key # feedback: Some words\. .*\.\.\.$/);
  const named = describeResult("take key", { ...result, transition: "the dream", finale: "the end" });
  assert.ok(named.length <= 200 && named.length > 190, named);
  assert.match(named, /\.\.\. # transition: the dream # finale: the end$/);
  assert.equal(describeResult("take key", { ...result, feedback: "", transition: "x".repeat(300) }).length, 200);
  // the command is never cut
  assert.ok(describeResult("y".repeat(210), result).startsWith("y".repeat(210) + " # feed"));
});

test("a script does not stop at a command which is expected to fail", () => {
  assert.deepEqual(parseScript("@take moon # no\n @ e\n@\n@ # x"), [
    { line: 1, command: "take moon", mustFail: true },
    { line: 2, command: "e", mustFail: true },
  ]);
  const { runner, play } = createGame("@take moon\n@look\ntake moon\nw");
  runner.run();
  assert.deepEqual(play(), ["take moon", "look", "take moon"]);
  // the second one did not fail
  assert.deepEqual([runner.done, runner.unexpected, runner.failed, runner.position], [[], [2], [1, 3], 4]);
  runner.edit(`# start\n${runner.text}`);
  assert.deepEqual(runner.unexpected, [3]);
  runner.restart();
  play();
  assert.deepEqual(runner.unexpected, []);
});
