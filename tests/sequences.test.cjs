// More commands in one line: "take lamp. look"
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  page,
  startEngine,
  loadInBuilder,
  saveEntity,
  findEntity,
  nextMessage,
  pressEnter,
  play,
  answerNext,
} = require("./helper.cjs");
const story = require("../aftertaste/brew/engine/game/story");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");

const FLAGS = { visible: true, takeable: true, droppable: true };
let hero;
let words;

async function save(type, data) {
  const { savedId } = await saveEntity(type, data);
  return findEntity(type, savedId);
}
const add = (name, LocationId, data) => save("thing", { name, LocationId, ...FLAGS, ...data });
const addVerb = (text, type) => save("word", { text, type });
const addSynonym = (text, name) =>
  save("word", { text, type: "name", CanonicalId: words.find((word) => word.text === name).id, isThing: true });
const findDirection = (text) => words.find((word) => word.text === text).id;

before(async () => {
  await startEngine();
  page.on("terminal-press-enter", pressEnter);
});

/** In the start location a key, a lamp, a feed and a pond, and a garden in the north */
beforeEach(async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  [hero] = await page.invoke("fetch-entities", "character");
  for (const name of ["key", "lamp", "feed"]) await add(name, hero.LocationId);
  await add("pond", hero.LocationId, { takeable: false });
  words = await page.invoke("fetch-entities", "word");
  const garden = await save("location", { name: "garden" });
  const start = await findEntity("location", hero.LocationId);
  for (const [from, direction, to] of [
    [start, "north", garden],
    [garden, "south", start],
  ]) {
    await page.invoke("save-changes", [
      {
        action: "set-direction",
        statusId: from.StatusId,
        directionId: findDirection(direction),
        locationId: to.id,
        verbId: null,
      },
    ]);
  }
  words = await page.invoke("fetch-entities", "word");
});

async function startGame({ hasPauses = false, zip = null } = {}) {
  zip ??= await page.invoke("save-story-zip");
  page.send("set-pauses", false); // the header is printed slowly
  const prompt = nextMessage("terminal-open-input");
  await page.invoke("load-memory-zip", zip);
  await prompt;
  page.send("set-pauses", hasPauses);
}

const carried = () =>
  Thing.findAllByWhere({ LocationId: hero.InventoryId })
    .map(({ name }) => name)
    .sort();
const place = () => story.getMainCharacter().getLocation().name;
/** Without the description of the locations */
const KEY = "You take the key.";
const LAMP = "You take the lamp.";

test("the separators of the commands, each of which takes a turn", async () => {
  await startGame();
  const joints = [
    ". ",
    ".",
    "; ",
    " then ",
    " and then ",
    ", then ",
    ", and then ",
    " and ",
    ", ",
    ", and ",
    " and please ",
  ];
  for (const joint of joints) {
    const { turns } = story;
    const reply = await play(`take key${joint}take lamp`);
    const echo = joint.includes("please") ? "> please take lamp" : "> take lamp";
    assert.deepEqual(reply, [KEY, echo, LAMP], joint);
    assert.equal(story.turns, turns + 2, joint);
    await play("drop all");
  }
  // three of them, and a dot at the end
  assert.equal((await play("take key. take lamp then drop key.")).at(-1), "You drop the key.");
  assert.deepEqual(carried(), ["lamp"]);
  assert.deepEqual(await play("."), ['I don\'t know how to ".".']);
});

test("take feed and throw it in the pond", async () => {
  const thrown = await addVerb("throw", "_2_action");
  const [feed, pond] = ["feed", "pond"].map((name) => Thing.findByName(name));
  await save("thing-thing-on-thing", {
    ActionId: thrown.id,
    PrepositionId: words.find(({ text }) => text === "in").id,
    ComplementStatusId: feed.StatusId,
    SupplementStatusId: pond.StatusId,
    BeforeStatusId: feed.StatusId,
    afterVisibility: false,
    afterText: "The fish are happy.",
  });
  await startGame();
  const { turns } = story;
  const reply = await play("take feed and throw it in the pond");
  const expected = [
    "You take the feed.",
    "> throw it in the pond",
    "You throw the feed in the pond.",
    "The fish are happy.",
  ];
  assert.deepEqual(reply, expected);
  assert.equal(story.turns, turns + 2);
});

test("and makes a list before a name, and a new command before a verb, a direction or a command", async () => {
  await startGame();
  const { turns } = story;
  assert.deepEqual(await play("take key and lamp and drop them"), [KEY, LAMP, "> drop them", "You drop the lamp."]);
  assert.equal(story.turns, turns + 2);
  await play("go north and south and n");
  assert.equal(place(), "garden");
  assert.match((await play("s, i")).at(-1), /^You currently own: a key/);
  assert.equal((await play("take lamp and again")).at(-1), "You already own the lamp.");
});

test("then and and can be parts of a name", async () => {
  await add("now and then", hero.LocationId);
  await add("north and look", hero.LocationId);
  await startGame();
  assert.deepEqual(await play("take now and then"), ["You take the now and then."]);
  assert.deepEqual(await play("take north and look then take key"), [
    "You take the north and look.",
    "> take key",
    KEY,
  ]);
});

test("an error ignores the rest of the line", async () => {
  await startGame();
  for (const [input, error] of [
    ["take pond. north", "You can't take the pond."],
    ["take moon. north", "I don't know what you're talking about."],
    ["frobnicate. north", 'I don\'t know how to "frobnicate".'],
    ["take. north", "I can't understand."],
    ["take key and pond. north", "You can't take the pond."],
  ]) {
    assert.equal((await play(input)).at(-1), error, input);
    assert.equal(place(), "start");
  }
  // after "and", an unknown verb is an unknown name
  await play("drop key");
  assert.deepEqual(await play("take key and frobnicate it"), ["I don't know what you're talking about."]);
  assert.deepEqual(carried(), []);
  // the next line is not touched
  assert.deepEqual(await play("take key"), [KEY]);
});

test("the rest waits for the answer to a question", async () => {
  for (const name of ["key", "lamp"]) await addSynonym("tool", name);
  await startGame();
  assert.match((await play("take tool. north")).at(-1), /^Which one/);
  // help, and an answer which is not understood, do not change it
  await play("help");
  await play("the purple one");
  assert.equal(place(), "start");
  const reply = await play("the key. drop it");
  assert.deepEqual(reply.slice(0, 5), [KEY, "> drop it", "You drop the key.", "> north", "You go north."]);
  assert.equal(place(), "garden");
});

test("another command, or a wrong answer, drops what was waiting", async () => {
  for (const name of ["key", "lamp"]) await addSynonym("tool", name);
  await startGame();
  await play("take tool. north");
  assert.deepEqual(await play("take feed"), ["You take the feed."]);
  assert.equal(place(), "start");
  await play("take tool. north");
  Thing.findByName("key").update({ takeable: false });
  assert.deepEqual(await play("key"), ["You can't take the key."]);
  assert.deepEqual([place(), await play("i")], ["start", ["You currently own: a feed."]]);
});

/** A transition when the key is taken */
async function addTransition(type) {
  const group = await save("text-group", { name: "the dream", type });
  const key = Thing.findByName("key");
  await save("text", { TextGroupId: group.id, text: "You dream." });
  await save("text", { TextGroupId: group.id, text: "You wake up." });
  const status = await save("thing-status", { ThingId: key.id, label: "taken" });
  await save("thing-on-thing", {
    ActionId: words.find(({ text }) => text === "take").id,
    ComplementStatusId: key.StatusId,
    BeforeStatusId: key.StatusId,
    AfterStatusId: status.id,
    [type === "finale" ? "FinaleId" : "TransitionId"]: group.id,
  });
}

test("the rest goes on after a transition, with and without the pauses", async () => {
  await addTransition("transition");
  // a copy for each game, because the first one changes the open story
  const zip = await page.invoke("save-story-zip");
  for (const hasPauses of [false, true]) {
    await startGame({ hasPauses, zip: zip.slice(0) });
    const reply = await play("take key. north");
    assert.ok(reply.indexOf("You wake up.") < reply.indexOf("> north"), reply.join("|"));
    assert.ok(reply.includes("You dream."));
    assert.equal(place(), "garden");
  }
});

test("save goes on when the file is saved, and not if the player cancels", async () => {
  await startGame();
  let isSaved = true;
  const listener = () => isSaved;
  page.on("save-game", listener);
  const reply = await play("take key. save. north");
  assert.deepEqual(reply.slice(0, 5), [KEY, "> save", "Game saved.", "> north", "You go north."]);
  isSaved = false;
  assert.deepEqual(await play("save. south"), ["Save game aborted."]);
  assert.equal(place(), "garden");
  page.off("save-game", listener);
});

test("nothing goes on after a restart, or after quit is refused", async () => {
  await startGame();
  answerNext(true);
  await play("take key. restart. north");
  assert.deepEqual([place(), carried()], ["start", []]);
  answerNext(false);
  assert.deepEqual(await play("quit. north"), ["Quit aborted."]);
  assert.equal(place(), "start");
});

test("the live mode has one result for each line", async () => {
  await startGame();
  const getResult = async (input) => {
    const result = nextMessage("command-result");
    await play(input);
    const [{ text, success, builtIn, answer }] = await result;
    return [text, success, builtIn, answer];
  };
  page.on("save-game", () => true);
  page.send("watch-game", true);
  assert.deepEqual(await getResult("take key. take lamp"), ["take key. take lamp", true, null, `${KEY} ${LAMP}`]);
  assert.deepEqual((await getResult("drop key. take pond. north")).slice(0, 3), [
    "drop key. take pond. north",
    false,
    null,
  ]);
  // a script cannot run it
  assert.deepEqual((await getResult("take key, save. drop key")).slice(0, 3), ["take key. drop key", true, null]);
  assert.deepEqual((await getResult("save")).slice(0, 3), ["save", true, "save"]);
  answerNext(true);
  assert.deepEqual((await getResult("take key. restart")).slice(0, 3), ["take key. restart", true, "restart"]);
  page.send("watch-game", false);
});

test("a finale ignores the rest, and the line has its result", async () => {
  await addTransition("finale");
  await startGame();
  page.send("watch-game", true);
  const printed = [];
  const listener = (text) => printed.push(text);
  page.on("terminal-print", listener);
  const result = nextMessage("command-result");
  const closed = nextMessage("set-current-view", (view) => view === "start");
  page.send("terminal-input", "take lamp. take key. north");
  const [{ success, finale }] = await result;
  assert.deepEqual([success, finale], [true, "the dream"]);
  await closed;
  page.off("terminal-print", listener);
  page.send("watch-game", false);
  assert.ok(printed.includes("> take key") && !printed.includes("> north"), printed.join("|"));
});

test("in Japanese, also with the verb which waits for its object", async () => {
  await saveEntity("thing", { id: Thing.findByName("key").id, name: "鍵" });
  await saveEntity("thing", { id: Thing.findByName("lamp").id, name: "時計" });
  await page.invoke("update-story-descriptor", { locale: "japanese" });
  await startGame();
  assert.deepEqual(await play("鍵を取る。時計を取る。"), [
    "鍵を手に入れました。",
    "> 時計を取る",
    "時計を手に入れました。",
  ]);
  await play("鍵と時計を捨てる");
  await startGame();
  assert.deepEqual(await play("取る。北へ行く"), ["何を？"]);
  const reply = await play("鍵");
  assert.deepEqual(reply.slice(0, 3), ["鍵を手に入れました。", "> 北へ行く", "そちらへ進みます。"]);
  assert.equal(place(), "garden");
});
