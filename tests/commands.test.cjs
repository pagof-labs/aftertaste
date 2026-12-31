// The commands which are in every story: moving, dropping what is owned, leaving the game
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { page, nextMessage, startEngine, startGame, answerNext, play } = require("./helper.cjs");
const story = require("../aftertaste/brew/engine/game/story");
const knowledge = require("../aftertaste/brew/engine/processing/parsing/knowledge");
const { Location } = require("../aftertaste/brew/engine/adb/entities/location");
const { LocationStatus } = require("../aftertaste/brew/engine/adb/entities/location-status");
const { Character } = require("../aftertaste/brew/engine/adb/entities/character");
const { Thing } = require("../aftertaste/brew/engine/adb/entities/thing");

before(startEngine);

const currentLocation = () => story.getMainCharacter().getLocation().name;
/** The exits of these stories lead to the end of the game, which would clear it */
function removeFinales() {
  for (const status of LocationStatus.findAll()) if (status.FinaleId) status.setFinale(null);
}
const locationOf = (thing) => Thing.findByName(thing).getLocation().name;

/** The toolshed and the garden of test.zip, connected in both directions while the door is open */
async function startWithOpenDoor() {
  await startGame("test.zip");
  removeFinales();
  for (const name of ["toolshed", "garden"]) {
    const location = Location.findByName(name);
    location.setStatus(LocationStatus.findByWhere({ LocationId: location.id, label: "door.opened" }));
  }
}

test("the player moves with a direction, or with a verb and a direction", async () => {
  await startWithOpenDoor();
  const moves = [
    ["east", "You go east.", "garden"],
    ["go west", "You go west.", "toolshed"],
    ["e", "You go east.", "garden"],
    ["walk west", "You go west.", "toolshed"],
  ];
  for (const [input, reply, location] of moves) {
    const [first, description] = await play(input);
    assert.equal(first, reply);
    assert.equal(currentLocation(), location, input);
    // the new location is described
    assert.equal(description, Location.findByName(location).getDescription().trimEnd());
  }
});

test("the player does not move where there is no exit", async () => {
  await startWithOpenDoor();
  assert.deepEqual(await play("west"), ["You can't go in that direction."]);
  assert.deepEqual(await play("go west"), ["You can't go in that direction."]);
  assert.equal(currentLocation(), "toolshed");
});

test("an exit can require its own verb", async () => {
  await startGame("test.zip");
  removeFinales();
  story.getMainCharacter().setLocation(Location.findByName("garden"));
  // the feedback of the direction, in the story
  const feedback = "You try to go north but the vegetation is too thick.";
  assert.deepEqual(await play("north"), [feedback]);
  assert.deepEqual(await play("go north"), [feedback]);
  assert.equal(currentLocation(), "garden");
  // the character cannot fly without the hammer
  assert.deepEqual(await play("fly north"), ["You can't do that.", "Do you think you have wings??"]);
  const hammer = Thing.findAll().find(({ StatusId }) => StatusId === 2);
  hammer.setLocation(story.getMainCharacter().getInventory());
  assert.equal((await play("fly west"))[0], "You can't fly in that direction.");
  assert.equal(currentLocation(), "garden");
  assert.equal((await play("fly north"))[0], "You fly north.");
  assert.notEqual(currentLocation(), "garden");
});

test("the player moves in Japanese", async () => {
  for (const input of ["北へ行く", "北に行って", "北"]) {
    await startGame("test_ja.zip");
    removeFinales();
    const garden = story.getMainCharacter().getLocation();
    assert.deepEqual(await play(input), ["そちらへは行けません。"], input);
    garden.setStatus(LocationStatus.findAll().find((status) => status.LocationId === garden.id && status.label === "開放"));
    assert.equal((await play(input))[0], "そちらへ進みます。");
    assert.notEqual(currentLocation(), garden.name, input);
  }
});

test("what is dropped stays in the location", async () => {
  await startGame("test.zip");
  const inventory = story.getMainCharacter().getInventory().name;
  await play("take cans of paint");
  assert.equal(locationOf("paints"), inventory);
  story.getMainCharacter().setLocation(Location.findByName("garden"));
  assert.equal((await play("drop cans of paint"))[0], "You drop the cans of paint.");
  assert.equal(locationOf("paints"), "garden");
});

test("what is not owned, or cannot be dropped, stays where it is", async () => {
  await startGame("test.zip");
  assert.deepEqual(await play("drop cans of paint"), ["You do not possess the cans of paint."]);
  assert.equal(locationOf("paints"), "toolshed");
  // it is in another location, but the player has read about it
  knowledge.read("a pencil");
  assert.deepEqual(await play("drop pencil"), ["No such thing is in your inventory."]);

  await play("take cans of paint");
  Thing.findByName("paints").update({ droppable: false });
  assert.deepEqual(await play("drop cans of paint"), ["You can't drop the cans of paint."]);
  assert.equal(locationOf("paints"), story.getMainCharacter().getInventory().name);
});

test("x examines", async () => {
  await startGame("test.zip");
  const reply = await play("examine tools");
  assert.equal(reply[0], "You examine the tools.");
  assert.deepEqual(await play("x tools"), reply);
});

test("dump counts what it logs", async () => {
  await startGame("test.zip");
  assert.deepEqual(await play("dump thing"), [`${Thing.findAll().length} entries logged to console`]);
  assert.deepEqual(await play("dump thing 1"), ["1 entry logged to console"]);
  assert.match((await play("dump"))[0], /^Usage: dump/);
  // a word which is not the name of an entity type
  assert.match((await play("dump tools"))[0], /^Usage: dump/);
});

test("the game goes on if the player does not confirm to quit", async () => {
  await startGame("test.zip");
  answerNext(false);
  // the prompt opens again only after the answer
  assert.deepEqual(await play("quit"), ["Quit aborted."]);
  assert.equal(currentLocation(), "toolshed");
});

test("the game is closed if the player confirms to quit", async () => {
  await startGame("test.zip");
  answerNext(true);
  let isPromptOpen = false;
  page.on("terminal-open-input", () => (isPromptOpen = true));
  const quitting = nextMessage("terminal-print", (text) => text === "Quitting...");
  const closed = nextMessage("set-current-view", (view) => view === "start");
  page.send("terminal-input", "quit");
  await Promise.all([quitting, closed]);
  assert.deepEqual(Character.findAll(), []);
  assert.equal(isPromptOpen, false);
});
