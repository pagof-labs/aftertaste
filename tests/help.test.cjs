// The command "help"
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { page, nextMessage, startEngine, startGame, play } = require("./helper.cjs");
const story = require("../aftertaste/brew/engine/game/story");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { Word, WordType } = require("../aftertaste/brew/engine/adb/entities/word");

before(startEngine);

const addWord = (data) => {
  const word = Word.create(data);
  word.setCanonical(word);
  return word;
};

test("help explains how to play, and takes no turn", async () => {
  await startGame("test.zip");
  const { turns } = story;
  const [text, ...others] = await play("help");
  assert.match(text, /^Type what you want to do.*\n- north, go west/);
  assert.match(text, /\n- save, load, restart, quit/);
  assert.deepEqual(others, []);
  for (const input of ["?", "HELP"]) assert.deepEqual(await play(input), [text], input);
  assert.equal(story.turns, turns);
});

test("help mentions wait only if the story has it", async () => {
  await startGame("test.zip");
  Word.findByText("wait")?.update({ text: "pause" });
  assert.doesNotMatch((await play("help"))[0], /wait/);
  addWord({ text: "wait", type: WordType._0_action });
  assert.match((await play("help"))[0], /\n- wait \(z\)/);
});

test("the examples of help do not reveal the names of the story", async () => {
  await startGame("test.zip");
  addWord({ text: "key", type: WordType.name, isThing: true });
  Thing.create({ name: "key", visible: false });
  const unknown = ["I don't know what you're talking about."];
  assert.deepEqual(await play("examine key"), unknown);
  await play("help");
  assert.deepEqual(await play("examine key"), unknown);
});

test("help does not change the last question and the last command", async () => {
  await startGame("test.zip");
  for (const name of ["big hammer", "small hammer"]) Thing.findByName(name).update({ visible: true });
  const question = await play("examine hammer");
  assert.match(question[0], /^Which one do you mean/);
  await play("help");
  const reply = await play("big");
  assert.equal(reply[0], "You examine the big hammer.");
  await play("help");
  assert.deepEqual(await play("again"), reply);
});

test("a verb of the author called help comes first", async () => {
  await startGame("test.zip");
  addWord({ text: "help", type: WordType._1_action });
  assert.deepEqual(await play("help"), ["I can't understand."]);
  assert.match((await play("?"))[0], /^Type what/);
});

test("the live mode knows that help is a built-in command", async () => {
  await startGame("test.zip");
  const results = [];
  page.send("watch-game", true);
  for (const input of ["help", "i", "examine tools"]) {
    // it comes just after the prompt is open
    const result = nextMessage("command-result");
    await play(input);
    results.push((await result)[0]);
  }
  page.send("watch-game", false);
  assert.deepEqual(results.map(({ builtIn, success }) => [builtIn, success]), [["help", true], ["inventory", true], [null, true]]);
});

test("help in Japanese", async () => {
  await startGame("test_ja.zip");
  for (const input of ["ヘルプ", "使い方", "？"]) assert.match((await play(input))[0], /^したいことを.*\n・北、/, input);
});
