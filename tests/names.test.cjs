// What the player means with a name, "it", "all" and "again"
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { startEngine, startGame, answerNext, play } = require("./helper.cjs");
const story = require("../aftertaste/brew/engine/game/story");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");
const { ThingStatusPossibility } = require("../aftertaste/brew/engine/adb/entities/thing-status-possibility");
const { Word, WordEntityType, WordType } = require("../aftertaste/brew/engine/adb/entities/word");

before(startEngine);

const thing = (name) => Thing.findByName(name);
const inventory = () => story.getMainCharacter().getInventory();
const owned = () => Thing.findAllByWhere({ LocationId: inventory().id }).map(({ name }) => name).sort();
const actions = () => story.stats.executedActionsNumber;

const BIG = "big hammer";
const SMALL = "small hammer";
const WHICH_HAMMER = "Which one do you mean: the big hammer or the small hammer?";

function addThing(name, locationName, sameStatusAs) {
  const added = Thing.create({ name, visible: true, takeable: true, droppable: true });
  added.setLocation(Location.findByName(locationName));
  added.setStatus(thing(sameStatusAs).getStatus());
  return added;
}

/** With its own word, unless the text is a synonym already */
function addNamedThing(name, ...others) {
  const word = Word.create({ text: name, type: WordType.name, isThing: true });
  word.setCanonical(word);
  return addThing(name, ...others);
}

/** The toolshed of test.zip, with both hammers visible */
async function startWithHammers() {
  await startGame("test.zip");
  for (const name of [BIG, SMALL]) thing(name).update({ visible: true });
}

function addSynonym(text, canonicalText) {
  const canonical = Word.findNameWord(canonicalText, WordEntityType.thing);
  const word = Word.create({ text, type: WordType.name, isThing: true });
  word.setCanonical(canonical);
  return word;
}

test("a synonym of two names asks which one, and the answer completes the command", async () => {
  for (const [answer, taken] of [
    ["big", BIG],
    ["the small one", SMALL],
    ["Small Hammer", SMALL],
    ["the big hammer", BIG],
  ]) {
    await startWithHammers();
    // instead of the ambiguous word which this story has
    for (const word of Word.findAllByWhere({ text: "hammer" })) word.setCanonical(Word.findByText("big hammer"));
    addSynonym("hammer", "small hammer");
    const before = actions();
    assert.deepEqual(await play("take hammer"), [WHICH_HAMMER]);
    assert.equal(actions(), before);
    assert.deepEqual(owned(), []);
    assert.equal((await play(answer))[0], `You take the ${taken === BIG ? "big" : "small"} hammer.`, answer);
    assert.deepEqual(owned(), [taken], answer);
    assert.equal(actions(), before + 1);
  }
});

test("the ambiguous words of the old stories ask too", async () => {
  await startWithHammers();
  assert.deepEqual(await play("take hammer"), [WHICH_HAMMER]);
  // not enough: the question is asked again
  assert.deepEqual(await play("hammer"), [WHICH_HAMMER]);
  await play("big");
  assert.deepEqual(owned(), [BIG]);
});

test("nothing is asked if only one of them can be meant", async () => {
  await startWithHammers();
  thing(SMALL).update({ visible: false });
  assert.equal((await play("take hammer"))[0], "You take the big hammer.");
  thing(SMALL).update({ visible: true });
  // one is owned and the other is not: the verb decides
  assert.equal((await play("drop hammer"))[0], "You drop the big hammer.");
  await play("take big hammer");
  assert.equal((await play("take hammer"))[0], "You take the small hammer.");
});

test("another command cancels the question", async () => {
  await startWithHammers();
  await play("take hammer");
  assert.equal((await play("examine tools"))[0], "You examine the tools.");
  assert.match((await play("big"))[0], /don't know how to "big"/);
  assert.deepEqual(owned(), []);
});

test("an answer can start with I mean", async () => {
  for (const answer of ["i mean the big one", "I meant big", "I mean the big hammer"]) {
    await startWithHammers();
    await play("take hammer");
    assert.equal((await play(answer))[0], "You take the big hammer.", answer);
  }
});

test("an answer which is not understood does not cancel the question", async () => {
  await startWithHammers();
  await play("take hammer");
  assert.match((await play("the purple one"))[0], /don't know what you're talking about/);
  // known words, but not a sentence
  await play("window tools");
  assert.deepEqual(owned(), []);
  assert.equal((await play("big"))[0], "You take the big hammer.");
  // it was answered
  assert.match((await play("small"))[0], /don't know how to "small"/);
  assert.deepEqual(owned(), [BIG]);
});

test("in Japanese an answer can end with のことです, also after one which is not understood", async () => {
  for (const answer of ["赤い花のことです", "赤い花のこと", "赤い花です"]) {
    await startGame("test_ja.zip");
    addNamedThing("赤い花", "庭", "手紙");
    addSynonym("花", "赤い花");
    await play("花を取る");
    await play("ぬぬぬ");
    await play(answer);
    assert.deepEqual(owned(), ["赤い花"], answer);
  }
});

test("a name comes before a synonym with the same text", async () => {
  await startWithHammers();
  for (const word of Word.findAllByWhere({ text: "hammer" })) word.setCanonical(Word.findByText("big hammer"));
  const name = Word.create({ text: "hammer", type: WordType.name, isThing: true });
  name.setCanonical(name);
  addThing("hammer", "toolshed", BIG);
  assert.match((await play("take hammer"))[0], /^Which one do you mean: the big hammer or the hammer\?/);
  assert.equal((await play("hammer"))[0], "You take the hammer.");
  assert.deepEqual(owned(), ["hammer"]);
});

test("a name can start with the one of a location, and share a synonym", async () => {
  await startGame("test.zip");
  thing("garden door").setLocation(Location.findByName("toolshed"));
  const question = await play("examine door");
  assert.deepEqual(question, ["Which one do you mean: the toolshed door or the garden door?"]);
  const reply = await play("garden");
  assert.equal(reply[1], thing("garden door").getStatus().description.trimEnd());
  assert.deepEqual(await play("examine garden door"), reply);
  assert.notDeepEqual(await play("examine toolshed door"), reply);
});

test("the second name of a command can be asked too", async () => {
  await startWithHammers();
  for (const name of [BIG, SMALL]) thing(name).setLocation(inventory());
  assert.deepEqual(await play("hit window with hammer"), [WHICH_HAMMER]);
  assert.match((await play("big"))[0], /^You hit the window with the big hammer\./);
});

test("it is the last thing which a command was about", async () => {
  await startGame("test.zip");
  assert.deepEqual(await play("take it"), [`I don't know what "it" is.`]);
  await play("examine cans of paint");
  assert.equal((await play("take it"))[0], "You take the cans of paint.");
  assert.equal((await play("drop them"))[0], "You drop the cans of paint.");
  // a name which was not found changes nothing
  await play("take pencil");
  assert.equal((await play("take it"))[0], "You take the cans of paint.");
  story.getMainCharacter().setLocation(Location.findByName("garden"));
  await play("drop it");
  story.getMainCharacter().setLocation(Location.findByName("toolshed"));
  assert.equal((await play("examine it"))[0], "You can't see any cans of paint here.");
  answerNext(true);
  await play("restart");
  assert.deepEqual(await play("take it"), [`I don't know what "it" is.`]);
});

test("it means the chosen one of two things with the same name", async () => {
  await startWithHammers();
  await play("examine hammer");
  await play("small");
  await play("take it");
  assert.deepEqual(owned(), [SMALL]);
});

test("again repeats the last command", async () => {
  await startGame("test.zip");
  assert.deepEqual(await play("again"), ["There is nothing to repeat."]);
  const reply = await play("examine tools");
  assert.deepEqual(await play("again"), reply);
  assert.deepEqual(await play("G"), reply);
  await play("frobnicate");
  assert.deepEqual(await play("g"), reply);
  await play("take cans of paint");
  assert.deepEqual(await play("g"), ["You already own the cans of paint."]);
});

test("again repeats a command with the answer to its question", async () => {
  await startWithHammers();
  await play("examine hammer");
  const reply = await play("big");
  assert.deepEqual(await play("again"), reply);
});

test("all takes and drops everything, as one action", async () => {
  await startWithHammers();
  thing("paints").update({ visible: false });
  const before = actions();
  const replies = await play("take all");
  assert.ok(replies.includes("You take the big hammer.") && replies.includes("You take the small hammer."), replies.join("\n"));
  assert.deepEqual(owned(), [BIG, SMALL]);
  assert.equal(actions(), before + 1);
  assert.deepEqual(await play("get everything"), ["There is nothing to take here."]);
  await play("drop all");
  assert.deepEqual(owned(), []);
  assert.deepEqual(await play("drop all"), ["You have nothing to drop."]);
  assert.deepEqual(await play("examine all"), ["You can only take, drop or put everything."]);
  assert.deepEqual(await play("all"), ["I can't understand."]);
});

test("all stops at a transition, and goes on when it is repeated", async () => {
  await startWithHammers();
  addNamedThing("splinter", "toolshed", "glass shard");
  const replies = await play("take all");
  // the cans of paint have the transition, and come before the splinter
  assert.ok(replies.some((text) => /uncannily heavy/.test(text)), replies.join("\n"));
  assert.deepEqual(owned(), [BIG, "paints", SMALL].sort());
  // also the note, which was under the cans
  const taken = (await play("again")).filter((text) => /^You take/.test(text));
  assert.deepEqual(taken, ["You take the note.", "You take the splinter."]);
});

test("all stops if the verb becomes impossible, and tells why", async () => {
  await startWithHammers();
  const possibility = ThingStatusPossibility.create({ possible: false, important: true, feedback: "Your hands are full." });
  possibility.setStatus(thing(BIG).getStatus());
  possibility.setAction(Word.findByText("take"));
  const before = actions();
  assert.deepEqual(await play("take all"), ["You take the big hammer.", "You can't do that.", "Your hands are full."]);
  assert.deepEqual(owned(), [BIG]);
  assert.equal(actions(), before + 1);
});

test("a word of the story comes before the special ones", async () => {
  await startGame("test.zip");
  addSynonym("it", "tools");
  assert.equal((await play("examine it"))[0], "You examine the tools.");
});

test("all, again and the questions work in Japanese", async () => {
  await startGame("test_ja.zip");
  assert.equal((await play("全部を取る")).filter((text) => /手に入れました/.test(text)).length > 0, true);
  assert.notDeepEqual(owned(), []);
  await play("全部捨てる");
  assert.deepEqual(owned(), []);
  const reply = await play("花を調べる");
  assert.deepEqual(await play("もう一度"), reply);

  addNamedThing("赤い花", "庭", "手紙");
  addSynonym("花", "赤い花");
  assert.deepEqual(await play("花を取る"), ["どれのことですか：花、赤い花？"]);
  await play("赤い花を");
  assert.deepEqual(owned(), ["赤い花"]);
});

test("in Japanese the object can be omitted, or be それ", async () => {
  await startGame("test_ja.zip");
  await play("花を調べる");
  assert.match((await play("取ってください"))[0], /^花を手に入れました/);
  assert.match((await play("それを捨てる"))[0], /^花を手放しました/);
  await play("手紙を調べる");
  assert.match((await play("取る"))[0], /^手紙を手に入れました/);
  assert.deepEqual(owned(), ["手紙"]);
  // it is not here any more
  await play("捨てる");
  thing("手紙").update({ visible: false });
  assert.deepEqual(await play("取る"), ["ここに手紙はありません。"]);
});

test("in Japanese the game asks the object if none was named yet", async () => {
  for (const answer of ["花", "花を", "はな"]) {
    await startGame("test_ja.zip");
    const before = actions();
    assert.deepEqual(await play("取る"), ["何を？"]);
    assert.equal(actions(), before);
    await play(answer);
    assert.deepEqual(owned(), ["花"], answer);
    assert.equal(actions(), before + 1);
  }
  await startGame("test_ja.zip");
  assert.deepEqual(await play("それを取る"), ["「それ」が何のことか分かりません。"]);
  await play("取る");
  // another command cancels the question
  await play("持ち物");
  assert.deepEqual(await play("花"), ["意味が分かりません。"]);
  assert.deepEqual(owned(), []);
});

test("in English a verb still needs its object", async () => {
  await startGame("test.zip");
  await play("examine tools");
  assert.deepEqual(await play("examine"), ["I can't understand."]);
});
