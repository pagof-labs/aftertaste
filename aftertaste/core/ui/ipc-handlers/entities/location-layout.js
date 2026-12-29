// Where the locations are on the map of the builder. The positions are in units of its grid, and the y axis goes down

/** The size of a location */
const BOX = { width: 12, height: 6 };

/** The distance between two locations which are next to each other. The gaps are equal, so that the diagonals are at 45° */
const CELL = { width: 17, height: 11 };

/** What must stay free around a location, for the connections */
const MARGIN = 2;

/** Where each direction leads, in cells and in layers */
const DIRECTIONS = {
  north: { x: 0, y: -1, layer: 0 },
  northeast: { x: 1, y: -1, layer: 0 },
  east: { x: 1, y: 0, layer: 0 },
  southeast: { x: 1, y: 1, layer: 0 },
  south: { x: 0, y: 1, layer: 0 },
  southwest: { x: -1, y: 1, layer: 0 },
  west: { x: -1, y: 0, layer: 0 },
  northwest: { x: -1, y: -1, layer: 0 },
  up: { x: 0, y: 0, layer: 1 },
  down: { x: 0, y: 0, layer: -1 },
};

const MIN_ROWS = 4; // of the locations without connections

const isFree = (position, placed) =>
  ![...placed.values()].some(
    (other) =>
      other.layer === position.layer &&
      Math.abs(other.x - position.x) < BOX.width + MARGIN &&
      Math.abs(other.y - position.y) < BOX.height + MARGIN,
  );

const move = ({ x, y, layer }, columns, rows, layers = 0) => ({
  x: x + columns * CELL.width,
  y: y + rows * CELL.height,
  layer: layer + layers,
});

/** The free place which is nearest to a position, on its layer */
function findNearest(position, placed) {
  for (let ring = 0; ; ring++) {
    const cells = [];
    for (let column = -ring; column <= ring; column++) {
      for (let row = -ring; row <= ring; row++) {
        if (Math.max(Math.abs(column), Math.abs(row)) === ring) cells.push({ column, row });
      }
    }
    const getDistance = ({ column, row }) => Math.hypot(column * CELL.width, row * CELL.height);
    cells.sort((a, b) => getDistance(a) - getDistance(b));
    for (const { column, row } of cells) {
      const candidate = move(position, column, row);
      if (isFree(candidate, placed)) return candidate;
    }
  }
}

/** The first free place from a position in a direction. `sign` is -1 to go backwards */
function findInDirection(position, direction, sign, placed) {
  const { x, y, layer } = DIRECTIONS[direction];
  if (layer !== 0) return findNearest(move(position, 0, 0, layer * sign), placed);
  for (let distance = 1; ; distance++) {
    const candidate = move(position, x * sign * distance, y * sign * distance);
    if (isFree(candidate, placed)) return candidate;
  }
}

/** Places all the locations which can be reached from those in the queue, following the exits both ways */
function spread(queue, exits, placed) {
  for (const id of queue) {
    const place = (other, direction, sign) => {
      if (placed.has(other)) return;
      placed.set(other, findInDirection(placed.get(id), direction, sign, placed));
      queue.push(other); // the loop goes on with it
    };
    for (const { from, direction, to } of exits) if (from === id) place(to, direction, 1);
    for (const { from, direction, to } of exits) if (to === id) place(from, direction, -1);
  }
}

const getMax = (placed, axis) => Math.max(...[...placed.values()].map((position) => position[axis]));
const getMin = (placed, axis) => Math.min(...[...placed.values()].map((position) => position[axis]));

/**
 * Completes the positions of the locations. Those which have a position keep it, except a loose one, which was placed
 * without connections and not moved by the user: it moves when it has the first connection.
 * @param {Object} map
 * @param {number[]} map.ids - The locations, from the oldest
 * @param {Array<{ from: number, direction: string, to: number }>} map.exits - The first ones are the most important, if
 *   they contradict each other
 * @param {number|undefined} map.startId - Where the main character is
 * @param {Object<number, { x: number, y: number, layer: number, isLoose?: boolean }>} positions - By location. Not changed
 * @returns {Object} the new positions, or the same object if nothing changes
 */
function placeLocations({ ids, exits, startId }, positions) {
  if (ids.length === 0) return Object.keys(positions).length > 0 ? {} : positions;

  const known = new Set(ids);
  exits = exits.filter(({ from, to, direction }) => {
    return from !== to && known.has(from) && known.has(to) && Object.hasOwn(DIRECTIONS, direction);
  });
  const connected = new Set(exits.flatMap(({ from, to }) => [from, to]));
  const start = known.has(startId) ? startId : (ids.find((id) => connected.has(id)) ?? ids[0]);

  const placed = new Map();
  const loose = new Map();
  for (const id of ids) {
    if (!positions[id]) continue;
    const { isLoose, x, y, layer } = positions[id];
    (isLoose ? loose : placed).set(id, { x, y, layer });
  }
  if (placed.size === 0) {
    placed.set(start, loose.get(start) ?? { x: 0, y: 0, layer: 0 });
    loose.delete(start);
  }
  spread(
    [...placed.keys()].sort((a, b) => (b === start) - (a === start)),
    exits,
    placed,
  );

  // the groups which are not connected to the others: next to them, from the top
  const ground = (placed.get(start) ?? loose.get(start) ?? placed.values().next().value).layer;
  for (const id of ids) {
    if (placed.has(id) || !connected.has(id)) continue;
    const group = new Map([[id, { x: 0, y: 0, layer: 0 }]]);
    spread([id], exits, group);
    // if it is made of loose locations, one of them does not move
    const anchor = [...group.keys()].find((member) => loose.has(member));
    const others = new Map([...placed, ...[...loose].filter(([other]) => !group.has(other))]);
    const offset = {
      x: getMax(others, "x") + CELL.width - getMin(group, "x"),
      y: getMin(placed, "y") - getMin(group, "y"),
      layer: ground,
    };
    if (anchor !== undefined) {
      placed.set(anchor, loose.get(anchor));
      spread([anchor], exits, placed);
      continue;
    }
    for (const [member, { x, y, layer }] of group) {
      placed.set(member, { x: x + offset.x, y: y + offset.y, layer: layer + offset.layer });
    }
  }

  // the locations without connections: in columns, next to all the others
  const result = new Map(placed);
  for (const id of ids) if (loose.has(id) && !connected.has(id)) result.set(id, { ...loose.get(id), isLoose: true });
  const corner = { x: getMax(placed, "x"), y: getMin(placed, "y"), layer: ground };
  const rows = Math.max(MIN_ROWS, Math.floor((getMax(placed, "y") - corner.y) / CELL.height) + 1);
  for (const id of ids) {
    if (result.has(id)) continue;
    for (let index = 0; !result.has(id); index++) {
      const candidate = move(corner, 1 + Math.floor(index / rows), index % rows);
      if (isFree(candidate, result)) result.set(id, { ...candidate, isLoose: true });
    }
  }

  const isSame = (a, b) => a.x === b?.x && a.y === b.y && a.layer === b.layer && !a.isLoose === !b.isLoose;
  const isUnchanged =
    result.size === Object.keys(positions).length && [...result].every(([id, value]) => isSame(value, positions[id]));
  return isUnchanged ? positions : Object.fromEntries(result);
}

/**
 * Moves a location to another layer: to the same place, or to the nearest one which is free.
 * @param {Object<number, { x: number, y: number, layer: number, isLoose?: boolean }>} positions - By location. Not changed
 * @param {number|string} id
 * @param {number} layers - How many: negative to go down
 * @returns {Object} the new positions
 */
function changeLayer(positions, id, layers) {
  const { [id]: position, ...others } = positions;
  const placed = new Map(Object.entries(others));
  return { ...positions, [id]: findNearest(move(position, 0, 0, layers), placed) };
}

exports.BOX = BOX;
exports.CELL = CELL;
exports.DIRECTIONS = DIRECTIONS;
exports.changeLayer = changeLayer;
exports.placeLocations = placeLocations;
