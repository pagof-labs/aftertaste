// The model and the geometry of the map of the locations, in the builder
const { test } = require("node:test");
const assert = require("node:assert/strict");
const MAP = "../web/builder/web-components/src/lib/map";
const { BOX, createCurve, createLineArrow, createLoop, createLoopArrow, createStubs, getBadgePlace, getSpot, LAYER_SHIFT, separate, VECTORS } = require(
  `${MAP}/map-geometry.js`,
);
const model = require(`${MAP}/map-model.js`);
const { exampleMap } = require("./map-example.cjs");

const { createStoryMap } = require(`${MAP}/story-map.js`);
const { limitStatuses } = require(`${MAP}/status-chips.js`);
const { chooseStatus, findReplacedExit } = require(`${MAP}/exit-form-model.js`);

const INITIAL = { id: "initial", label: "initial" };
const { locations, exits } = exampleMap;
const byId = new Map(locations.map((location) => [location.id, location]));
const groups = model.groupExits(locations, exits);
const connections = model.pairExits(groups);
const findGroup = (id) => groups.find((group) => group.id === id);
const findConnection = (id) => connections.find(({ exit, wayBack }) => exit.id === id || wayBack?.id === id);

test("an exit is neutral only if it is in all the statuses", () => {
  assert.deepEqual(findGroup("garden-south-hall").colors, [model.NEUTRAL_COLOR]);
  const library = byId.get("library");
  assert.deepEqual(findGroup("library-west-study").colors, [model.getStatusColor(library, "lit")]);
  assert.deepEqual(
    findGroup("library-north-gallery").colors,
    ["lit", "burnt", "ruined"].map((status) => model.getStatusColor(library, status)),
  );
});

test("the initial status has the same color in all the locations", () => {
  const colors = locations.map((location) => model.getStatusColor(location, "initial"));
  assert.equal(new Set(colors).size, 1);
});

test("ten statuses have different colors, with the same saturation", () => {
  const statuses = Array.from({ length: 11 }, (_, id) => ({ id, label: id === 0 ? "initial" : `status ${id}` }));
  const colors = statuses.map(({ id }) => model.getStatusColor({ statuses }, id));
  assert.equal(new Set(colors.slice(0, 10)).size, 10);
  assert.equal(new Set(colors.map((color) => color.split(" ")[1])).size, 1);
  assert.equal(colors[10], colors[1]); // they start again, without that of the initial one
});

test("each exit is drawn once, with its way back, except the stubs", () => {
  const drawn = connections.flatMap(({ exit, wayBack }) => (wayBack ? [exit.id, wayBack.id] : [exit.id]));
  const lines = groups.filter(({ isStub }) => !isStub).map(({ id }) => id);
  assert.deepEqual(drawn.sort(), lines.sort());

  assert.equal(findConnection("hall-north-garden"), findConnection("garden-south-hall"));
  assert.equal(findConnection("garden-north-pond"), findConnection("pond-west-garden"));
  assert.equal(findConnection("pond-south-kitchen").wayBack, null);
  assert.equal(findConnection("forest-north-forest").wayBack, null);
});

test("an exit up or down is a stub only if it leads to another layer", () => {
  assert.ok(findGroup("hall-up-landing").isStub);
  assert.ok(!findGroup("kitchen-south-cellar").isStub);
  const create = (from, direction, to) => ({ from, direction, to, status: "initial" });
  const places = ["a", "b"].map((id) => ({ id, layer: 1, statuses: [INITIAL] }));
  const pairs = model.pairExits(model.groupExits(places, [create("a", "up", "b"), create("b", "down", "a")]));
  assert.deepEqual(
    pairs.map(({ id, wayBack }) => [id, wayBack.id]),
    [["a-up-b", "b-down-a"]],
  );
});

test("the stubs reach the box of the other layer, side by side in the middle, and before the badge", () => {
  for (const [direction, sign] of [["up", -1], ["down", 1]]) {
    const stubs = createStubs(direction, 3);
    const end = LAYER_SHIFT.x * sign; // the shift is the same on both axes
    for (const { line } of stubs) {
      assert.deepEqual([line[0][0].x, line[0][0].y || 0], [0, 0]);
      assert.deepEqual(line[1][3], { x: 0, y: end });
    }
    assert.deepEqual(stubs.map(({ line }) => Math.round(Math.abs(line[0][3].x))), [12, 0, 12]);
    assert.equal(new Set(stubs.map(({ area }) => area.x)).size, 3);
    assert.ok((getBadgePlace(direction, 0, true).y - getSpot(direction).y - end) * sign > 0);
  }
});

test("the opposite direction is preferred as the way back, whatever the order", () => {
  const places = ["a", "b"].map((id) => ({ id, statuses: [INITIAL] }));
  const create = (from, direction, to) => ({ from, direction, to, status: "initial" });
  const pairs = model.pairExits(
    model.groupExits(places, [create("a", "east", "b"), create("a", "north", "b"), create("b", "south", "a")]),
  );
  assert.equal(pairs.find(({ exit }) => exit.direction === "north").wayBack.direction, "south");
  assert.equal(pairs.find(({ exit }) => exit.direction === "east").wayBack, null);
});

test("a status highlights its exits, where they lead, and the exits which come back", () => {
  const lit = model.getHighlight(groups, "library", "lit");
  assert.deepEqual([...lit.locations].sort(), ["gallery", "hall", "study", "tower"]);
  assert.deepEqual([...lit.exits].sort(), [
    "gallery-south-library",
    "hall-southwest-library",
    "library-north-gallery",
    "library-northeast-hall",
    "library-up-tower",
    "library-west-study",
    "study-east-library",
    "tower-down-library",
  ]);
  // the study leads here, but this status does not lead to the study
  const initial = model.getHighlight(groups, "library", "initial");
  assert.deepEqual([...initial.exits].sort(), ["hall-southwest-library", "library-northeast-hall"]);
  assert.ok(model.getHighlight(groups, "hall", "initial").locations.has("landing"));
});

test("only the exits of the hovered status are highlighted", () => {
  const highlight = model.getHighlight(groups, "library", "lit");
  const up = findGroup("library-up-tower");
  assert.equal(model.isHighlighted(highlight, up, "lit"), true);
  assert.equal(model.isHighlighted(highlight, up, "burnt"), false);
  assert.equal(model.isHighlighted(highlight, findGroup("library-down-cave"), "ruined"), false);
  assert.equal(model.isHighlighted(highlight, findGroup("study-east-library"), null), true);
  assert.equal(model.isHighlighted(null, up, "lit"), false);
});

test("the other layers are faded or hidden", () => {
  const ground = model.getVisibility(locations, groups, 0, 2);
  assert.equal(ground.get("hall"), "current");
  assert.equal(ground.get("landing"), "adjacent");
  assert.equal(ground.get("attic"), "distant");
  assert.equal(ground.get("crypt"), "distant");
  assert.equal(model.getVisibility(locations, groups, 1, 2).get("crypt"), "hidden");

  const near = model.getVisibility(locations, groups, 0, 1);
  assert.equal(near.get("landing"), "adjacent");
  assert.equal(near.get("attic"), "hidden");
  assert.equal(near.get("crypt"), "hidden");

  // only those where an exit of the current layer leads, also up or down
  const alone = model.getVisibility(locations, groups, 0, 0);
  for (const id of ["landing", "tower", "cellar", "cave"]) assert.equal(alone.get(id), "adjacent");
  for (const id of ["bedroom", "attic", "crypt"]) assert.equal(alone.get(id), "hidden");

  // whatever its layer is. A stub from there is not drawn here, but a line is
  const getAlone = (direction, from, to) => {
    const status = byId.get(from).statuses[0].id;
    const others = model.groupExits(locations, [{ from, status, direction, to }]);
    return model.getVisibility(locations, others, 0, 0).get("attic");
  };
  assert.equal(getAlone("up", "island", "attic"), "adjacent");
  assert.equal(getAlone("down", "attic", "island"), "hidden");
  assert.equal(getAlone("east", "attic", "island"), "adjacent");

  // the connections only if one of their ends is in the current layer
  const isShown = (id, visibility) => model.isConnectionShown(findConnection(id), visibility);
  assert.equal(isShown("hall-north-garden", ground), true);
  assert.equal(isShown("kitchen-south-cellar", ground), true);
  assert.equal(isShown("landing-east-bedroom", ground), false);
  assert.equal(isShown("landing-east-bedroom", model.getVisibility(locations, groups, 1, 1)), true);
});

const place = ({ x, y }, direction) => ({ x: x + getSpot(direction).x, y: y + getSpot(direction).y });

test("a curve starts and ends at the spots, in their directions, and has no corner in the middle", () => {
  const assertVector = (from, to, expected) => {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    assert.ok(length > 0);
    assert.ok(Math.abs((to.x - from.x) / length - expected.x) < 1e-9);
    assert.ok(Math.abs((to.y - from.y) / length - expected.y) < 1e-9);
  };
  for (const direction of Object.keys(VECTORS)) {
    for (const back of Object.keys(VECTORS)) {
      for (const position of [
        { x: 290, y: 0 },
        { x: 0, y: 170 },
        { x: -290, y: -170 },
        { x: 0, y: 0 },
      ]) {
        if (direction === back && position.x === 0 && position.y === 0) continue;
        const [source, target] = [place({ x: 0, y: 0 }, direction), place(position, back)];
        const [first, second] = createCurve(source, direction, target, back);
        assert.deepEqual([first[0], second[3]], [source, target]);
        assert.deepEqual(first[3], second[0]);
        assertVector(first[0], first[1], VECTORS[direction]);
        assertVector(second[3], second[2], VECTORS[back]);
        const length = Math.hypot(first[3].x - first[2].x, first[3].y - first[2].y);
        assertVector(second[0], second[1], {
          x: (first[3].x - first[2].x) / length,
          y: (first[3].y - first[2].y) / length,
        });
      }
    }
  }
});

test("a curve between close spots which face each other does not double back", () => {
  for (const distance of [20, 40, 50, 60, 100]) {
    const halves = createCurve({ x: 0, y: 0 }, "south", { x: 0, y: distance }, "north");
    const points = halves.flat().map(({ y }) => y);
    assert.deepEqual(
      points,
      points.toSorted((a, b) => a - b),
    );
  }
});

test("the lines of more statuses are together only at the ends", () => {
  const halves = createCurve({ x: 0, y: 0 }, "east", { x: 100, y: 0 }, "west");
  assert.deepEqual(separate(halves, 1), [halves]);
  const lines = separate(halves, 3);
  assert.deepEqual(lines[1], halves);
  for (const [first, second] of lines) {
    assert.deepEqual(
      [first[0], second[3]],
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
    );
    assert.deepEqual(first[3], second[0]);
  }
  assert.equal(new Set(lines.map(([first]) => first[3].y)).size, 3);
});

test("the arrow of a one-way exit is in the middle of its line, towards the destination", () => {
  const line = createCurve({ x: 0, y: 0 }, "east", { x: 100, y: 0 }, "west");
  const [tip, ...base] = createLineArrow(line);
  assert.deepEqual(tip, { x: 56, y: 0 });
  assert.deepEqual(base, [
    { x: 44, y: 5 },
    { x: 44, y: -5 },
  ]);
  // wider, but not longer
  assert.deepEqual(createLineArrow(line, true), [tip, { x: 44, y: 7.5 }, { x: 44, y: -7.5 }]);
});

test("a curve which leaves on the wrong side passes next to the box", () => {
  const [[, , , middle]] = createCurve(
    place({ x: 0, y: 0 }, "north"),
    "north",
    place({ x: 0, y: 170 }, "south"),
    "south",
  );
  assert.ok(middle.x > BOX.width);
});

test("the lines of more statuses have the same shape in all the connections", () => {
  const round = (points) => points.flat().map(({ x, y }) => [x, y].map((value) => Math.round(value * 1000) / 1000 || 0));
  // a stub is as the half of a line with a way back
  const [half] = createCurve({ x: 0, y: 0 }, "north", { x: 0, y: LAYER_SHIFT.y * 2 }, "south");
  const middle = ([a, b, c, d], axis) => (a[axis] + 3 * b[axis] + 3 * c[axis] + d[axis]) / 8;
  const stubs = createStubs("up", 2);
  separate([half], 2).forEach(([points], index) => {
    const { line } = stubs[index];
    assert.deepEqual(round([line[0][0], line[1][3]]), round([points[0], points[3]]));
    assert.deepEqual(round([line[0][3]]), round([{ x: middle(points, "x"), y: middle(points, "y") }]));
  });
  // one way: two parts, as far from each other in the middle as those of a half
  const lines = separate(createCurve({ x: 0, y: 0 }, "north", { x: 0, y: -200 }, "south"), 2);
  assert.equal(Math.abs(lines[0][0][3].x), 6);
  assert.equal(Math.abs(stubs[0].line[0][3].x), 6);
});

test("the exits of a location to itself are separate, also if they are opposite", () => {
  const forest = [{ id: "forest", statuses: [INITIAL] }];
  const create = (direction) => ({ from: "forest", status: "initial", direction, to: "forest" });
  const loops = model.pairExits(model.groupExits(forest, [create("north"), create("south")]));
  assert.deepEqual(
    loops.map(({ exit, wayBack }) => [exit.direction, wayBack]),
    [
      ["north", null],
      ["south", null],
    ],
  );
});

test("the arrow of a loop is opposite to the spot, clockwise", () => {
  const [tip, ...base] = createLoopArrow({ x: 0, y: -10, radius: 10 }, "north");
  assert.deepEqual(tip, { x: 6, y: -20 });
  assert.deepEqual(base, [
    { x: -6, y: -15 },
    { x: -6, y: -25 },
  ]);
});

test("a loop touches its spot, outside the box", () => {
  for (const [direction, vector] of Object.entries(VECTORS)) {
    const spot = getSpot(direction);
    for (const index of [0, 1]) {
      const { x, y, radius } = createLoop(spot, direction, index);
      assert.ok(Math.abs(Math.hypot(x - spot.x, y - spot.y) - radius) < 1e-9);
      assert.ok((x - spot.x) * vector.x + (y - spot.y) * vector.y > 0);
    }
  }
});

test("the map of a story has its locations and exits, without inventories and directions with only a verb", () => {
  const map = createStoryMap({
    story: {
      mainCharacterName: "hero",
      locationPositions: { 1: { x: 0, y: 0, layer: 0 }, 2: { x: 17, y: 0, layer: 0 }, 3: { x: 34, y: 0, layer: 0 } },
    },
    // the last one has no position yet
    locations: [
      { id: 1, name: "big hall", protected: true },
      { id: 2, name: "garden" },
      { id: 3, name: "hero inventory" },
      { id: 4, name: "new" },
    ],
    locationStatuses: [
      { id: 10, LocationId: 1, label: "dark" },
      { id: 11, LocationId: 1, label: "initial" },
      { id: 12, LocationId: 2, label: "initial" },
    ],
    words: [
      { id: 20, text: "east", CanonicalId: 20 },
      { id: 21, text: "e", CanonicalId: 20 },
      { id: 22, text: "fly", CanonicalId: 22 },
      { id: 23, text: "soar", CanonicalId: 22 },
      { id: 24, text: "go", CanonicalId: 24 },
    ],
    directions: [
      { FromStatusId: 10, DirectionId: 20, ToLocationId: 2, VerbId: 23 },
      { FromStatusId: 11, DirectionId: 21, ToLocationId: 2, VerbId: 24 },
      { FromStatusId: 12, DirectionId: 20, ToLocationId: null, VerbId: 22 },
    ],
    characters: [{ id: 30, name: "hero", LocationId: 2, InventoryId: 3 }],
  });
  assert.deepEqual(map, {
    locations: [
      {
        id: "1",
        name: "big hall",
        isProtected: true,
        x: 0,
        y: 0,
        layer: 0,
        statuses: [
          { id: 11, label: "initial" },
          { id: 10, label: "dark" },
        ],
        characters: [],
        things: [],
        carriers: [],
      },
      {
        id: "2",
        name: "garden",
        isProtected: false,
        x: 17,
        y: 0,
        layer: 0,
        statuses: [{ id: 12, label: "initial" }],
        characters: [{ id: 30, name: "hero", isProtected: false, isMain: true, isInvisible: false }],
        things: [],
        carriers: [],
      },
    ],
    exits: [
      { from: "1", status: 10, direction: "east", to: "2", verb: "fly" },
      { from: "1", status: 11, direction: "east", to: "2", verb: null },
    ],
    startId: "2",
    mainCharacterLocationId: "2",
  });
});

test("the verbs of the exits are grouped by direction, with the colors of their statuses", () => {
  const library = byId.get("library");
  const create = (status, direction, to, verb = null) => ({ from: "library", status, direction, to, verb });
  const verbs = model.getVerbs(library, [
    ...library.statuses.map(({ id }) => create(id, "north", "gallery", "climb")),
    create("lit", "west", "study", "fly"),
    create("burnt", "west", "hall", "fly"),
    create("ruined", "west", "study", "jump"),
    create("initial", "west", "study"),
    create("lit", "east", "hall"),
    { ...create("initial", "south", "library", "swim"), from: "hall" },
  ]);
  assert.deepEqual([...verbs.keys()], ["north", "west"]);
  assert.deepEqual(
    verbs.get("north").map(({ verb, colors }) => [verb, colors]),
    [["climb", [model.NEUTRAL_COLOR]]],
  );
  const color = (status) => model.getStatusColor(library, status);
  const [fly, jump] = verbs.get("west");
  assert.deepEqual([fly.verb, fly.colors], ["fly", [color("lit"), color("burnt")]]);
  assert.deepEqual([jump.verb, jump.colors], ["jump", [color("ruined")]]);
  assert.deepEqual(fly.exits, [
    { id: "library-west-study", from: "library", status: "lit" },
    { id: "library-west-hall", from: "library", status: "burnt" },
  ]);
});

test("the badges of the verbs are outside the box, and after the loops", () => {
  for (const [direction, vector] of Object.entries(VECTORS)) {
    const spot = getSpot(direction);
    const getDistance = ({ x, y }) => (x - spot.x) * vector.x + (y - spot.y) * vector.y;
    assert.ok(getDistance(getBadgePlace(direction)) > 0);
    for (const count of [1, 3]) {
      const loop = createLoop(spot, direction, count - 1);
      assert.ok(getDistance(getBadgePlace(direction, count)) > getDistance(loop) + loop.radius);
    }
  }
  // on the left of the west spot and centered on it, and above the north one
  const { shiftX, shiftY } = getBadgePlace("west");
  assert.deepEqual([shiftX, shiftY], [-1, -0.5]);
  assert.deepEqual([getBadgePlace("north").shiftX, getBadgePlace("north").shiftY], [-0.5, -1]);
});

test("the statuses which do not fit in the box are counted", () => {
  const create = (count) => Array.from({ length: count }, (_, id) => ({ id, label: `s${id}` }));
  const limit = (count, width) => {
    const { shown, hidden } = limitStatuses(create(count), false, () => width);
    return [shown.length, hidden.length];
  };
  assert.deepEqual(limit(4, 30), [4, 0]);
  assert.deepEqual(limit(9, 40), [9, 0]);
  assert.deepEqual(limit(12, 40), [8, 4]);
  // names longer than the box take a row each
  assert.deepEqual(limit(5, 500), [2, 3]);
});

test("the form of an exit starts from the initial status, or from the first one with an exit", () => {
  const statuses = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assert.equal(chooseStatus(statuses, () => false), 1);
  assert.equal(chooseStatus(statuses, (id) => id > 1), 2);
  assert.equal(chooseStatus([], () => false), null);
});

test("the way back replaces an exit only if it leads elsewhere, in the status which gets it", () => {
  const data = {
    locations: [{ id: 1 }, { id: 2, StatusId: 21 }, { id: 3 }],
    locationStatuses: [
      { id: 10, LocationId: 1, label: "initial" },
      { id: 21, LocationId: 2, label: "dark" },
      { id: 20, LocationId: 2, label: "initial" },
    ],
    directions: [{ FromStatusId: 20, DirectionId: 101, ToLocationId: 3 }],
    words: [
      { id: 100, type: "direction", text: "north" },
      { id: 101, type: "direction", text: "south" },
    ],
  };
  const find = (exit, changes) => findReplacedExit({ from: 1, direction: "north", to: 2, ...exit }, { ...data, ...changes });
  assert.deepEqual(find(), { from: 2, direction: "south", to: 3 });
  assert.equal(find({ from: 3 }), null);
  assert.equal(find({ to: 1 }), null);
  assert.equal(find({ to: null }), null);
  assert.equal(find({ to: -1 }), null); // a new location
  assert.equal(find({ direction: "south" }), null);
  assert.equal(find({}, { directions: [{ FromStatusId: 21, DirectionId: 101, ToLocationId: 3 }] }), null);
});

test("the statuses have the exits of the initial one, unless they override or negate them", () => {
  const status = (id, LocationId, label) => ({ id, LocationId, label });
  const exit = (FromStatusId, DirectionId, ToLocationId, negated) => ({ FromStatusId, DirectionId, ToLocationId, negated });
  const map = createStoryMap({
    story: { locationPositions: { 1: { x: 0, y: 0, layer: 0 }, 2: { x: 17, y: 0, layer: 0 } } },
    locations: [
      { id: 1, name: "hall" },
      { id: 2, name: "garden" },
    ],
    locationStatuses: [status(10, 1, "initial"), status(11, 1, "night"), status(12, 1, "closed"), status(13, 2, "initial")],
    words: ["north", "east", "south"].map((text, index) => ({ id: 20 + index, text, CanonicalId: 20 + index })),
    directions: [exit(10, 20, 2), exit(10, 21, 2), exit(10, 22, 2), exit(11, 21, 1), exit(12, 22, null, true)],
    characters: [],
  });
  const shown = Object.fromEntries(model.groupExits(map.locations, map.exits).map((group) => [group.id, group]));
  assert.deepEqual(shown["1-north-2"].statuses, [10, 11, 12]);
  assert.deepEqual(shown["1-north-2"].colors, [model.NEUTRAL_COLOR]);
  assert.deepEqual(shown["1-east-2"].statuses, [10, 12]);
  assert.deepEqual(shown["1-east-1"].statuses, [11]);
  assert.deepEqual(shown["1-south-2"].statuses, [10, 11]);
});

test("while a game is shown the map has its characters and the current statuses, but starts from the same place", async () => {
  const { createStoryMap } = await import("../web/builder/web-components/src/lib/map/story-map.js");
  const map = createStoryMap({
    story: { mainCharacterName: "hero", locationPositions: { 1: { x: 0, y: 0, layer: 0 }, 2: { x: 0, y: 0, layer: 1 } } },
    locations: [
      { id: 1, name: "hall", StatusId: 11 },
      { id: 2, name: "attic", StatusId: 12 },
    ],
    locationStatuses: [
      { id: 10, label: "initial", LocationId: 1 },
      { id: 11, label: "dark", LocationId: 1 },
      { id: 12, label: "initial", LocationId: 2 },
    ],
    directions: [],
    words: [],
    characters: [{ id: 30, name: "hero", LocationId: 1 }],
    playedCharacters: [{ id: 30, name: "hero", LocationId: 2 }],
  });
  assert.equal(map.startId, "1");
  assert.equal(map.mainCharacterLocationId, "2");
  assert.deepEqual(
    map.locations.map(({ characters }) => characters.map(({ name }) => name)),
    [[], ["hero"]],
  );
  assert.deepEqual(
    map.locations.map(({ statuses }) => statuses.filter(({ isCurrent }) => isCurrent).map(({ id }) => id)),
    [[11], [12]]
  );
});

test("the characters are in their locations, the main one first", async () => {
  const { createStoryMap } = await import("../web/builder/web-components/src/lib/map/story-map.js");
  const { locations } = createStoryMap({
    story: { mainCharacterName: "hero", locationPositions: { 1: { x: 0, y: 0, layer: 0 } } },
    locations: [{ id: 1, name: "hall" }],
    locationStatuses: [],
    directions: [],
    words: [],
    characters: [
      { id: 30, name: "old king", visible: true, LocationId: 1 },
      { id: 31, name: "ghost", visible: false, LocationId: 1 },
      { id: 32, name: "hero", visible: false, LocationId: 1 },
      { id: 33, name: "nobody", visible: true, LocationId: null },
    ],
  });
  const { characters } = locations[0];
  assert.deepEqual(
    characters.map(({ name, isInvisible }) => [name, isInvisible]),
    [["hero", false], ["ghost", true], ["old king", false]],
  );
});

test("the things are in their locations, in alphabetical order", async () => {
  const { createStoryMap } = await import("../web/builder/web-components/src/lib/map/story-map.js");
  const { locations } = createStoryMap({
    story: { locationPositions: { 1: { x: 0, y: 0, layer: 0 }, 2: { x: 17, y: 0, layer: 0 } } },
    locations: [
      { id: 1, name: "hall" },
      { id: 2, name: "garden" },
    ],
    locationStatuses: [],
    directions: [],
    words: [],
    characters: [],
    things: [
      { id: 40, name: "old lamp", visible: true, protected: true, LocationId: 1 },
      { id: 41, name: "key", visible: false, LocationId: 1 },
      { id: 42, name: "nothing", visible: true, LocationId: null },
    ],
  });
  assert.deepEqual(
    locations.map(({ things }) => things),
    [
      [
        { id: 41, name: "key", isProtected: false, isInvisible: true, container: null, things: [] },
        { id: 40, name: "old lamp", isProtected: true, isInvisible: false, container: null, things: [] },
      ],
      [],
    ],
  );
});

test("the things contain others, also nested, and the characters have what they carry", async () => {
  const { createStoryMap } = await import("../web/builder/web-components/src/lib/map/story-map.js");
  const thing = (id, name, LocationId, ContentsId = null) => ({ id, name, visible: true, LocationId, ContentsId });
  const toNames = (rows) => rows.map(({ name, things }) => (things.length > 0 ? [name, toNames(things)] : name));
  const getNames = (playedCharacters) => {
    const { things, carriers } = createStoryMap({
      story: { mainCharacterName: "hero", locationPositions: { 1: { x: 0, y: 0, layer: 0 } } },
      locations: [{ id: 1, name: "hall" }],
      locationStatuses: [],
      directions: [],
      words: [],
      characters: [
        { id: 30, name: "goblin", LocationId: 1, InventoryId: 2 },
        { id: 31, name: "hero", LocationId: 1, InventoryId: 3 },
        { id: 32, name: "beggar", LocationId: 1, InventoryId: 4 },
      ],
      playedCharacters,
      things: [
        thing(40, "table", 1, 5),
        thing(41, "chest", 1, 6),
        thing(42, "bag", 6, 7),
        thing(43, "coin", 7),
        thing(44, "axe", 6),
        thing(45, "purse", 2, 8),
        thing(46, "ring", 8),
        thing(47, "lamp", 3),
        thing(48, "nothing", null),
      ],
    }).locations[0];
    return { things: toNames(things), carriers: toNames(carriers) };
  };
  const things = [["chest", ["axe", ["bag", ["coin"]]]], "table"];
  const hero = ["hero", ["lamp"]];
  assert.deepEqual(getNames(null), { things, carriers: [hero, ["goblin", [["purse", ["ring"]]]]] });
  // in a game, where the characters are now
  assert.deepEqual(getNames([{ id: 31, name: "hero", LocationId: 1, InventoryId: 3 }]), { things, carriers: [hero] });
});

test("the amounts of the variables are with the things, where they are", async () => {
  const { createStoryMap } = await import("../web/builder/web-components/src/lib/map/story-map.js");
  const coins = { id: 50, name: "money", itemName: "coins", itemSingular: "coin", value: 3, amounts: { 1: 1, 2: 5, 4: 0 } };
  const getNames = (value) => {
    const { things, carriers } = createStoryMap({
      story: { mainCharacterName: "hero", locationPositions: { 1: { x: 0, y: 0, layer: 0 } } },
      locations: [{ id: 1, name: "hall" }],
      locationStatuses: [],
      directions: [],
      words: [],
      characters: [
        { id: 30, name: "hero", LocationId: 1, InventoryId: 3 },
        { id: 31, name: "goblin", LocationId: 1, InventoryId: 4 },
      ],
      things: [{ id: 40, name: "bag", visible: true, LocationId: 1, ContentsId: 2 }],
      variables: [{ ...coins, value }, { id: 51, name: "health", value: 9 }],
    }).locations[0];
    const toNames = (rows) => rows.map(({ name, things }) => [name, ...toNames(things)]);
    return [toNames(things), toNames(carriers)];
  };
  const things = [["bag", ["5 coins"]], ["1 coin"]];
  assert.deepEqual(getNames(3), [things, [["hero", ["3 coins"]]]]);
  assert.deepEqual(getNames("random(1, 6)"), [things, [["hero", ["random(1, 6) coins"]]]]);
  assert.deepEqual(getNames(-2), [things, []]);
});

test("the current status keeps its place, and is shown also if it would not fit", () => {
  const getShown = (current, count) => {
    const statuses = Array.from({ length: count }, (_, id) => ({ id, label: `s${id}`, isCurrent: id === current }));
    const { shown, hidden } = limitStatuses(statuses, false, () => 40);
    assert.equal(shown.length + hidden.length, count);
    return shown.map(({ id }) => id);
  };
  assert.deepEqual(getShown(2, 4), [0, 1, 2, 3]);
  assert.deepEqual(getShown(2, 12), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(getShown(10, 12), [0, 1, 2, 3, 4, 5, 6, 10]);
});

const { getSearchLocationId, getStatusTexts, isEmptyQuery, searchEntities } = require(`${MAP}/../entity-search.js`);
const searchRows = {
  locations: [
    { id: 1, name: "old café" },
    { id: 2, name: "hero inventory" },
    { id: 3, name: "tower", builder_notes: "Near the old\ncafé" },
    { id: 4, name: "がっこう" },
  ],
  characters: [{ id: 1, name: "hero", LocationId: 3, InventoryId: 2 }],
  things: [
    { id: 1, name: "big hammer", LocationId: 2 },
    { id: 2, name: "hammer", LocationId: null },
    { id: 3, name: "nail", LocationId: 3 },
  ],
  locationStatuses: [{ id: 1, LocationId: 3, label: "initial", description: "A tower." }],
  characterStatuses: [{ id: 1, CharacterId: 1, label: "angry", presence: "John the brave" }],
  thingStatuses: [
    { id: 1, ThingId: 3, label: "initial", description: "A nail." },
    { id: 2, ThingId: 3, label: "bent", description: "A text about a hammer." },
  ],
};
const search = (query) => searchEntities(query, searchRows).map(({ entity }) => entity.name);

test("search: the names are before the other fields, and first those which start with the text", () => {
  assert.deepEqual(search("hammer"), ["hammer", "big hammer", "nail"]);
  assert.deepEqual(search("  "), []);
  assert.deepEqual(search("nothing"), []);
});

test("search: case, accents and the order of the words do not matter", () => {
  assert.deepEqual(search("CAFE old"), ["old café", "tower"]);
  assert.deepEqual(search("cafe\u0301"), ["old café", "tower"]);
});

test("search: the Japanese voicing marks make other letters", () => {
  assert.deepEqual(search("がっ"), ["がっこう"]);
  assert.deepEqual(search("かっ"), []);
});

test("search: the notes and the texts of the statuses are searched, but not the label of the initial one", () => {
  assert.deepEqual(search("near"), ["tower"]);
  assert.deepEqual(search("bent"), ["nail"]);
  assert.deepEqual(search("john"), ["hero"]);
  assert.deepEqual(search("text about"), ["nail"]);
  assert.deepEqual(search("bent about"), []); // in two fields
  assert.deepEqual(search("initial"), []);
});

test("search: the texts of the consequences and of the possibilities find what has them", () => {
  const rows = {
    "thing-status-possibility": [{ StatusId: 2, feedback: "It is stuck" }],
    "character-status-possibility": [{ StatusId: 1, feedback: null }],
    "thing-on-location": [{ ComplementStatusId: 1, afterText: "The wall shakes" }],
    "zero-location-on-character": [
      { StatusId: 1, afterText: "You dream" },
      { StatusId: 1, afterText: "Ignored", negated: true },
    ],
  };
  const statusTexts = getStatusTexts((type) => rows[type]);
  assert.equal(statusTexts.length, 3);
  const find = (query) => searchEntities(query, { ...searchRows, statusTexts }).map(({ entity }) => entity.name);
  assert.deepEqual(find("stuck"), ["nail"]);
  assert.deepEqual(find("WALL"), ["nail"]);
  assert.deepEqual(find("dream"), ["tower"]);
  assert.deepEqual(find("ignored"), []);
  assert.deepEqual(find("stuck wall"), []); // in two texts
});

test("search: the verbs of the consequences and of the possibilities find what has them", () => {
  const rows = {
    word: [{ id: 1, text: "fly" }, { id: 2, text: "smash" }, { id: 3, text: "eat" }],
    "thing-status-possibility": [
      { StatusId: 2, ActionId: 1, feedback: "" },
      { StatusId: 2, ActionId: 3, negated: true },
    ],
    "character-on-thing": [{ ComplementStatusId: 1, ActionId: 2, afterText: null }],
  };
  const statusTexts = getStatusTexts((type) => rows[type]);
  const find = (query) => searchEntities(query, { ...searchRows, statusTexts }).map(({ entity }) => entity.name);
  assert.deepEqual(find("fly"), ["nail"]);
  assert.deepEqual(find("smash"), ["hero"]);
  assert.deepEqual(find("eat"), []);
});

test("search: the names of the variables which are changed or in the conditions find what has them", () => {
  const rows = {
    variable: [{ id: 1, name: "tokens" }, { id: 2, name: "unused" }, { id: 3, name: "coins" }],
    "character-on-variable": [{ ComplementStatusId: 1, VariableId: 3, operator: "+", value: 1, conditions: null }],
    "thing-on-thing": [
      {
        ComplementStatusId: 2,
        conditions: [
          { type: "turns", operator: ">", value: 3 },
          { type: "variable", VariableId: 1, operator: ">=", value: 2 },
        ],
      },
      { ComplementStatusId: 1, conditions: null },
    ],
    "zero-location-on-character": [
      { StatusId: 1, conditions: [{ type: "location", operator: "=", LocationId: 1 }] },
      { StatusId: 1, conditions: [{ type: "chance", operator: "<", value: 50 }], negated: true },
    ],
  };
  const statusTexts = getStatusTexts((type) => rows[type]);
  const find = (query) => searchEntities(query, { ...searchRows, statusTexts }).map(({ entity }) => entity.name);
  assert.deepEqual(find("TOKEN"), ["nail"]);
  assert.deepEqual(find("turns"), ["nail"]);
  assert.deepEqual(find("location"), ["tower"]);
  assert.deepEqual(find("coins"), ["hero"]);
  assert.deepEqual(find("unused"), []);
  assert.deepEqual(find("chance"), []);
});

test("search: the words, the text groups and the inventories are found only if they are requested", () => {
  const rows = {
    ...searchRows,
    words: [{ id: 1, text: "smash", builder_notes: "As break" }],
    textGroups: [{ id: 1, name: "finale" }],
    texts: [{ id: 1, TextGroupId: 1, text: "The end." }],
  };
  const find = (query, options) => searchEntities(query, rows, options).map(({ type, entity }) => `${type} ${entity.id}`);
  assert.deepEqual(find("smash"), ["word 1"]);
  assert.deepEqual(find("break"), ["word 1"]);
  assert.deepEqual(find("finale"), ["text-group 1"]);
  assert.deepEqual(find("the end"), ["text-group 1"]);
  assert.deepEqual(search("smash"), []);
  assert.deepEqual(find("inventory"), []);
  assert.deepEqual(find("inventory", { withInventories: true }), ["location 2"]);
});

test("search: a text with only spaces is empty", () => {
  for (const query of ["", "  "]) assert.equal(isEmptyQuery(query), true);
  assert.equal(isEmptyQuery("a"), false);
});

test("search: the inventories are not found, and what they contain is where their owner is", () => {
  assert.deepEqual(search("inventory"), []);
  const [hero] = searchRows.characters;
  const [carried, nowhere, nail] = searchRows.things;
  const getId = (type, entity) => getSearchLocationId(type, entity, searchRows);
  assert.equal(getId("location", searchRows.locations[0]), "1");
  assert.equal(getId("character", hero), "3");
  assert.equal(getId("thing", carried), "3");
  assert.equal(getId("thing", nail), "3");
  assert.equal(getId("thing", nowhere), null);
});

test("containers: their hidden locations are not on the map, and are not found by the search", () => {
  const rows = {
    locations: [
      { id: 1, name: "hall" },
      { id: 2, name: "chest contents" },
      { id: 3, name: "bag contents" },
      { id: 4, name: "hero inventory" },
    ],
    characters: [{ id: 1, name: "hero", LocationId: 1, InventoryId: 4 }],
    things: [
      { id: 1, name: "chest", LocationId: 1, ContentsId: 2 },
      { id: 2, name: "bag", LocationId: 2, ContentsId: 3 },
      { id: 3, name: "coin", LocationId: 3 },
      { id: 4, name: "box", LocationId: 4, ContentsId: 5 },
      { id: 5, name: "ring", LocationId: 5 },
    ],
    locationStatuses: [],
  };
  const positions = Object.fromEntries([1, 2, 3, 4].map((id) => [id, { x: id, y: 0, layer: 0 }]));
  const map = createStoryMap({ ...rows, story: { locationPositions: positions }, directions: [], words: [] });
  assert.deepEqual(map.locations.map(({ name }) => name), ["hall"]);

  const find = (query, options) => searchEntities(query, rows, options).map(({ entity }) => entity.name);
  assert.deepEqual(find("contents"), []);
  assert.deepEqual(find("contents", { withInventories: true }), ["bag contents", "chest contents"]);
  // where the outermost container is, also if a character carries it
  for (const id of [2, 3, 5]) assert.equal(getSearchLocationId("thing", rows.things[id - 1], rows), "1");
});
