// What the map draws, from the locations and their exits
export const OPPOSITES = {
  north: "south",
  south: "north",
  east: "west",
  west: "east",
  northeast: "southwest",
  southwest: "northeast",
  northwest: "southeast",
  southeast: "northwest",
  up: "down",
  down: "up",
};

export const NEUTRAL_COLOR = "#adb5bd";

// The colors of the statuses have the same saturation. The lightness changes, to make similar hues easier to tell apart,
// but each of them must be readable as a text on the box of a location, and under a black one
const createStatusColor = (hue, lightness) => `hsl(${hue} 85% ${lightness}%)`;
const INITIAL_COLOR = createStatusColor(214, 58); // blue
const OTHER_COLORS = [
  createStatusColor(22, 58), // orange
  createStatusColor(142, 82), // mint
  createStatusColor(338, 61), // pink
  createStatusColor(273, 67), // purple
  createStatusColor(190, 58), // cyan
  createStatusColor(49, 58), // yellow
  createStatusColor(7, 82), // salmon
  createStatusColor(96, 58), // lime
  createStatusColor(300, 76), // magenta
];
/** For the color reference. The first one is that of the initial status */
export const STATUS_COLORS = [INITIAL_COLOR, ...OTHER_COLORS];

/** The color of a status, given its id. They start again in each location, but the initial one is always the same */
export function getStatusColor({ statuses }, id) {
  const others = statuses.filter(({ label }) => label !== "initial");
  const index = others.findIndex((status) => status.id === id);
  return index < 0 ? INITIAL_COLOR : OTHER_COLORS[index % OTHER_COLORS.length];
}

/** The colors of some statuses of a location: only a neutral one if they are all its statuses */
const getColors = (location, statuses) =>
  location.statuses.every(({ id }) => statuses.includes(id))
    ? [NEUTRAL_COLOR]
    : statuses.map((status) => getStatusColor(location, status));

const getExitId = ({ from, direction, to }) => `${from}-${direction}-${to}`;

/**
 * Merges the exits which differ only by the status, and gives them their colors: a neutral one if all have the exit.
 * An exit up or down is a stub if it leads to another layer: the two boxes are usually one over the other, and a line
 * between them would go around them
 */
export function groupExits(locations, exits) {
  const groups = new Map();
  for (const { from, status, direction, to } of exits) {
    const id = getExitId({ from, direction, to });
    if (!groups.has(id)) groups.set(id, { id, from, direction, to, statuses: [] });
    const { statuses } = groups.get(id);
    if (!statuses.includes(status)) statuses.push(status);
  }
  const byId = new Map(locations.map((location) => [location.id, location]));
  return [...groups.values()].map((group) => {
    const [from, to] = [byId.get(group.from), byId.get(group.to)];
    const isStub = ["up", "down"].includes(group.direction) && from.layer !== to.layer;
    return { ...group, isStub, colors: getColors(from, group.statuses) };
  });
}

/**
 * The verbs which the exits of a location require, by direction. The same verb is there only once in a direction, also if
 * its exits lead to different places.
 * @returns {Map<string, Array<{ verb: string, statuses: any[], colors: string[], exits: Object[] }>>} exits has the id of
 *   the group of each exit, for isHighlighted
 */
export function getVerbs(location, exits) {
  const directions = new Map();
  for (const exit of exits) {
    const { from, status, direction, verb } = exit;
    if (!verb || from !== location.id) continue;
    if (!directions.has(direction)) directions.set(direction, []);
    const verbs = directions.get(direction);
    let item = verbs.find((other) => other.verb === verb);
    if (!item) verbs.push((item = { verb, statuses: [], exits: [] }));
    if (!item.statuses.includes(status)) item.statuses.push(status);
    item.exits.push({ id: getExitId(exit), from, status });
  }
  for (const verbs of directions.values()) {
    for (const item of verbs) item.colors = getColors(location, item.statuses);
  }
  return directions;
}

/** Whether an exit leads to its own location */
export const isLoop = ({ from, to }) => from === to;

/**
 * Joins each exit to its way back, except the stubs, if there is one: preferably that in the opposite direction. An exit which leads
 * to its own location has no way back: also if there is one in the opposite direction, they are two separate loops.
 * @returns {Array<{ id: string, exit: Object, wayBack: Object|null }>}
 */
export function pairExits(groups) {
  const drawn = groups.filter(({ isStub }) => !isStub);
  const paired = new Set();
  const connections = [];
  const connect = (exit, wayBack) => {
    paired.add(exit).add(wayBack);
    connections.push({ id: exit.id, exit, wayBack });
  };
  const findWayBack = (exit, isValid) =>
    drawn.find(
      (other) =>
        !isLoop(exit) && !paired.has(other) && other.from === exit.to && other.to === exit.from && isValid(other),
    );

  // all the opposite ones first, so that another exit cannot take them
  for (const exit of drawn) {
    if (paired.has(exit)) continue;
    const wayBack = findWayBack(exit, ({ direction }) => direction === OPPOSITES[exit.direction]);
    if (wayBack) connect(exit, wayBack);
  }
  for (const exit of drawn) {
    if (!paired.has(exit)) connect(exit, findWayBack(exit, () => true) ?? null);
  }
  return connections;
}

/**
 * What is highlighted for a status of a location: its exits, the locations where they lead, and all the exits which come
 * back from there. Also up and down.
 * @returns {{ from: any, status: string, exits: Set<string>, locations: Set<any> }} with the ids
 */
export function getHighlight(groups, from, status) {
  const exits = groups.filter((group) => group.from === from && group.statuses.includes(status));
  const locations = new Set(exits.map(({ to }) => to));
  const returns = groups.filter((group) => group.to === from && group.from !== from && locations.has(group.from));
  return { from, status, exits: new Set([...exits, ...returns].map(({ id }) => id)), locations };
}

/** Whether an exit is highlighted in a status: null for an exit which is in all of them */
export function isHighlighted(highlight, { id, from }, status) {
  if (!highlight?.exits?.has(id)) return false;
  return status === null || from !== highlight.from || status === highlight.status;
}

const FADED = { 1: "adjacent", 2: "distant" };

/**
 * How each location is shown: "current", "adjacent" (faded), "distant" (more faded, two layers away) or "hidden". The
 * exits of the current layer always have their destination, whatever its layer is, or they would seem to lead nowhere.
 * The same is for the start of a line which comes from another layer. A stub is drawn only where it starts.
 * @param {Object[]} groups - See groupExits
 * @param {number} depth - How many layers are shown above and below the current one: 0, 1 or 2
 * @returns {Map<any, string>} by id of the location
 */
export function getVisibility(locations, groups, currentLayer, depth) {
  const visibility = new Map(
    locations.map(({ id, layer }) => {
      if (layer === currentLayer) return [id, "current"];
      const distance = Math.abs(layer - currentLayer);
      return [id, (distance <= depth && FADED[distance]) || "hidden"];
    }),
  );
  const current = new Set(locations.filter(({ layer }) => layer === currentLayer).map(({ id }) => id));
  for (const { from, to, isStub } of groups) {
    if (current.has(from) && !current.has(to)) visibility.set(to, "adjacent");
    if (current.has(to) && !current.has(from) && !isStub) visibility.set(from, "adjacent");
  }
  return visibility;
}

/** Whether a connection is drawn: only if it starts or ends in the current layer. The others show only their boxes */
export const isConnectionShown = ({ exit }, visibility) =>
  [exit.from, exit.to].some((id) => visibility.get(id) === "current");
