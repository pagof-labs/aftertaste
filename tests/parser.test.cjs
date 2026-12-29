// How an input is split in words
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { startEngine, startGame, play } = require("./helper.cjs");
const { i18n, ParseLocale } = require("../aftertaste/core/i18n");
const InputParser = require("../aftertaste/brew/engine/processing/parsing/input-parser");
const { WordMap } = require("../aftertaste/brew/engine/processing/parsing/word-mapping");

before(startEngine);

/** The texts found in an input, by kind */
function tokenize(input) {
  const locale = i18n.isJapanese ? ParseLocale.JAPANESE : ParseLocale.ASCII;
  const { words, stopWords, ambiguousWords, unknownTokens } = InputParser.tokenizer[locale].tokenize(input);
  const texts = (list) => list.map(({ text }) => text);
  return { words: texts(words), stopWords: texts(stopWords), ambiguous: texts(ambiguousWords), unknown: unknownTokens };
}

const NOTHING_ELSE = { stopWords: [], ambiguous: [], unknown: [] };

test("words can have up to three parts, anywhere in the input", async () => {
  await startGame("test.zip");
  const inputs = {
    "take cans of paint": ["take", "cans of paint"],
    "pick up cans of paint": ["pick up", "cans of paint"],
    "pick up pencil": ["pick up", "pencil"],
    "examine glass shard": ["examine", "glass shard"],
    "pick up": ["pick up"],
    // the part of a longer word is a word too
    "pick pencil": ["pick", "pencil"],
    "cans of paint with big hammer": ["cans of paint", "with", "big hammer"],
  };
  for (const [input, words] of Object.entries(inputs)) {
    assert.deepEqual(tokenize(input), { ...NOTHING_ELSE, words }, input);
  }
});

test("stop words are ignored, and numbers are words", async () => {
  await startGame("test.zip");
  const { words, stopWords } = tokenize("please examine the pencil");
  assert.deepEqual([words, stopWords], [["examine", "pencil"], ["please", "the"]]);
  assert.deepEqual(await play("examine the pencil"), await play("examine pencil"));
  assert.deepEqual(tokenize("dump thing 12").words, ["dump", "thing", "12"]);
});

test("the case of the input does not matter", async () => {
  await startGame("test.zip");
  for (const input of ["Pick up cans of paint", "PICK UP CANS OF PAINT", "pIcK Up Cans Of pAiNt"]) {
    assert.deepEqual(tokenize(input), { ...NOTHING_ELSE, words: ["pick up", "cans of paint"] }, input);
  }
  assert.deepEqual(tokenize("Please Examine THE Pencil").stopWords, ["please", "the"]);
  // what is not understood is repeated as it was typed
  assert.deepEqual(tokenize("Frobnicate Pencil").unknown, ["Frobnicate"]);

  const reply = await play("examine tools");
  assert.equal(reply[0], "You examine the tools.");
  assert.deepEqual(await play("Examine Tools"), reply);
  assert.deepEqual(await play("EXAMINE THE TOOLS"), reply);
});

test("the case matters only between the command i and the ignored word I", async () => {
  await startGame("test.zip");
  assert.deepEqual(tokenize("i"), { ...NOTHING_ELSE, words: ["i"] });
  assert.deepEqual(tokenize("I examine tools"), { ...NOTHING_ELSE, words: ["examine", "tools"], stopWords: ["I"] });
  // alone, "I" has no other meaning
  assert.deepEqual(await play("I"), await play("i"));
  assert.match((await play("I"))[0], /^You currently own/);
  assert.deepEqual(await play("The"), [i18n.__("cant_understand_sentence")]);
});

test("the player is told which words are not understood", async () => {
  await startGame("test.zip");
  // it can mean two things, but neither was ever visible
  assert.deepEqual(await play("examine hammer"), ['I do not understand the following words: "hammer"']);
  assert.deepEqual(tokenize("frobnicate pencil quickly").unknown, ["frobnicate", "quickly"]);
  const [reply] = await play("frobnicate pencil quickly");
  // the pencil is somewhere else, and the player does not know it yet
  assert.match(reply, /frobnicate, pencil, quickly/);
  // known words, in an order which means nothing
  assert.deepEqual(await play("tools examine"), [i18n.__("cant_understand_sentence")]);
});

test("Japanese is split without spaces", async () => {
  await startGame("test_ja.zip");
  for (const input of ["花を取る", "花 を 取る", "花を、取る。", "花を取る!", "　花を取る　"]) {
    assert.deepEqual(tokenize(input), { ...NOTHING_ELSE, words: ["花", "を", "取る"] }, input);
  }
  assert.deepEqual(tokenize("花を取ってください"), { ...NOTHING_ELSE, words: ["花", "を", "取って"], stopWords: ["ください"] });
  // full-width letters and digits
  assert.deepEqual(tokenize("ｄｕｍｐ ｔｈｉｎｇ １２").words, ["dump", "thing", "12"]);
  // English commands, in any case
  assert.deepEqual(tokenize("花をTake"), { ...NOTHING_ELSE, words: ["花", "を", "take"] });
  assert.deepEqual(tokenize("ＤＵＭＰ Thing 12").words, ["dump", "thing", "12"]);
  assert.deepEqual(await play("I"), await play("i"));
});

test("unknown Japanese words are not split where they contain a particle", async () => {
  await startGame("test_ja.zip");
  // と and に are particles
  assert.deepEqual(tokenize("とけいを取る"), { ...NOTHING_ELSE, words: ["を", "取る"], unknown: ["とけい"] });
  assert.deepEqual(tokenize("時計と花").unknown, ["時計"]);
  assert.deepEqual(tokenize("時計と花").words, ["と", "花"]);
  assert.match((await play("とけいを取る"))[0], /とけい/);
});

test("the two complements can be in any order in Japanese", async () => {
  await startGame("test_ja.zip");
  for (const input of ["扉を鍵で開ける", "鍵で扉を開ける"]) {
    const { words } = InputParser.tokenizer[ParseLocale.JAPANESE].tokenize(input);
    const map = new WordMap(words);
    assert.deepEqual(
      [map.getVerb(), map.getComplement(), map.getPreposition(), map.getSupplement()].map(({ text }) => text),
      ["開ける", "扉", "で", "鍵"],
      input
    );
  }
});
