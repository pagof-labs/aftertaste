// Where the locations are placed on the map of the builder
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  changeLayer,
  DIRECTIONS,
  placeLocations,
} = require("../aftertaste/core/ui/ipc-handlers/entities/location-layout");

const at = (x, y, layer = 0) => ({ x, y, layer });
const loose = (x, y, layer = 0) => ({ x, y, layer, isLoose: true });
const exit = (from, direction, to) => ({ from, direction, to });

/** Checks also that placing them again changes nothing */
function place(ids, exits, positions = {}, startId = 1) {
  const map = { ids, exits, startId };
  const before = structuredClone(positions);
  const placed = placeLocations(map, positions);
  assert.deepEqual(positions, before);
  assert.equal(placeLocations(map, placed), placed);
  return placed;
}

test("a location goes next to the one it is connected to, in each direction", () => {
  for (const [direction, { x, y, layer }] of Object.entries(DIRECTIONS)) {
    const there = at(x * 17 || 0, y * 11 || 0, layer);
    assert.deepEqual(place([1, 2], [exit(1, direction, 2)]), { 1: at(0, 0), 2: there });
    // the exit can be only in the new location
    const back = at(-x * 17 || 0, -y * 11 || 0, -layer || 0);
    assert.deepEqual(place([1, 2], [exit(2, direction, 1)]), { 1: at(0, 0), 2: back });
  }
});

test("if the place is taken, a location goes further in the same direction", () => {
  const positions = { 1: at(0, 0), 2: at(0, -11) };
  assert.deepEqual(place([1, 2, 3], [exit(1, "north", 2), exit(1, "north", 3)], positions)[3], at(0, -22));
  // also if the other one was dragged, and is only partly there
  assert.deepEqual(place([1, 2, 3], [exit(1, "north", 3)], { 1: at(0, 0), 2: at(8, -15) })[3], at(0, -33));
});

test("up and down take the nearest free place of the layer", () => {
  const exits = [exit(1, "up", 2), exit(1, "up", 3)];
  assert.deepEqual(place([1, 2, 3], exits, { 1: at(34, 22), 2: at(34, 22, 1) })[3], at(34, 11, 1));
});

test("the locations which have a position do not move, whatever their exits are", () => {
  const positions = { 1: at(0, 0), 2: at(7, 40, 3) };
  assert.equal(placeLocations({ ids: [1, 2], exits: [exit(1, "north", 2)], startId: 1 }, positions), positions);
});

test("a whole story is placed from the start, whatever the ids are", () => {
  const exits = [exit(1, "east", 2), exit(2, "south", 3), exit(3, "down", 4), exit(3, "north", 3)];
  assert.deepEqual(place([1, 2, 3, 4], exits, {}, 3), { 3: at(0, 0), 2: at(0, -11), 1: at(-17, -11), 4: at(0, 0, -1) });
});

test("the first exit wins if they contradict each other", () => {
  assert.deepEqual(place([1, 2], [exit(1, "north", 2), exit(1, "east", 2)])[2], at(0, -11));
  assert.deepEqual(place([1, 2], [exit(1, "east", 2), exit(1, "north", 2)])[2], at(17, 0));
});

test("a location without connections is beside the others, until it has the first one", () => {
  const alone = place([1, 2, 3, 4], [exit(1, "south", 2)]);
  assert.deepEqual([alone[3], alone[4]], [loose(17, 0), loose(17, 11)]);

  const connected = place([1, 2, 3, 4], [exit(1, "south", 2), exit(2, "up", 3)], alone);
  assert.deepEqual(connected, { ...alone, 3: at(0, 11, 1) });
  // then it does not move any more
  assert.deepEqual(place([1, 2, 3, 4], [exit(1, "west", 3), exit(1, "south", 2)], connected), connected);
});

test("a location which was dragged does not move with the first connection", () => {
  const positions = { 1: at(0, 0), 2: at(40, 40) };
  assert.deepEqual(place([1, 2], [exit(1, "north", 2)], positions), positions);
});

test("two loose locations which are connected stay together, and only one moves", () => {
  const positions = { 1: at(0, 0), 2: loose(17, 0), 3: loose(17, 11) };
  assert.deepEqual(place([1, 2, 3], [exit(2, "east", 3)], positions), { 1: at(0, 0), 2: at(17, 0), 3: at(34, 0) });
});

test("a group which is not connected to the start is beside the others, with its shape", () => {
  const exits = [exit(1, "north", 2), exit(3, "west", 4), exit(4, "down", 5)];
  assert.deepEqual(place([1, 2, 3, 4, 5, 6], exits), {
    1: at(0, 0),
    2: at(0, -11),
    3: at(34, -11),
    4: at(17, -11),
    5: at(17, -11, -1),
    6: loose(51, -11),
  });
});

test("many locations without connections are in columns, and never overlap", () => {
  const ids = Array.from({ length: 12 }, (_, i) => i + 1);
  const places = Object.values(place(ids, [])).map(({ x, y }) => `${x},${y}`);
  assert.equal(new Set(places).size, 12);
  assert.ok(places.includes("17,33") && places.includes("34,0"));
});

test("a location moves to the same place of another layer, or to the nearest free one", () => {
  const positions = { 1: at(0, 0), 2: at(34, 0), 3: at(0, 0, 1), 4: loose(51, 0) };
  const before = structuredClone(positions);
  assert.deepEqual(changeLayer(positions, 1, -1), { ...positions, 1: at(0, 0, -1) });
  assert.deepEqual(changeLayer(positions, 1, 1), { ...positions, 1: at(0, -11, 1) });
  // the user moved it, so it is not loose any more, and stays there with its first connection
  const moved = changeLayer(positions, 4, 1);
  assert.deepEqual(moved, { ...positions, 4: at(51, 0, 1) });
  assert.deepEqual(place([1, 2, 3, 4], [exit(1, "north", 4)], moved), moved);
  assert.deepEqual(positions, before);
});

test("the positions of the deleted locations are removed", () => {
  assert.deepEqual(place([1], [], { 1: at(0, 0), 2: at(17, 0) }), { 1: at(0, 0) });
  assert.deepEqual(place([], [], { 1: at(0, 0) }), {});
});

test("a story without a start is placed too, and wrong exits are ignored", () => {
  assert.deepEqual(place([1, 2, 3], [exit(3, "east", 2), exit(1, "inside", 2), exit(1, "east", null)], {}, null), {
    2: at(0, 0),
    3: at(-17, 0),
    1: loose(17, 0),
  });
});
