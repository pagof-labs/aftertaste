/**
 * The characters who choose by themselves where to go, without a command. Instead of `ToLocationId` the consequence has
 * `movement`, one of MOVEMENTS, and `within`: the ids of the only locations where it can go, or null for all of them.
 * Shared by the worker and the page, so it works on plain values. Do not require entities here, or they end up in the page
 * bundles.
 */
const WANDER = "wander";
const FOLLOW = "follow";

/** "wander": through an exit chosen by chance. "follow": one step closer to the main character */
const MOVEMENTS = Object.freeze([WANDER, FOLLOW]);

/** Throws if a consequence has a movement which this version does not know */
function checkMovement({ movement, within, ToLocationId }) {
  if (movement != null && !MOVEMENTS.includes(movement)) {
    throw new Error(`"${movement}" is not a movement which this version of Aftertaste knows`);
  }
  if (movement && ToLocationId) throw new Error("who wanders or follows cannot also move to a location");
  if (within != null && (!Array.isArray(within) || !within.every(Number.isInteger))) {
    throw new Error("wrong locations of a movement");
  }
}

/** The list as it must be saved: in order, without repetitions, and null if it is empty or without a movement */
const normalizeWithin = ({ movement, within }) =>
  movement && within?.length > 0 ? [...new Set(within)].sort((a, b) => a - b) : null;

/** Whether a consequence lets a character go to some locations, and this is one of them */
const movesWithin = ({ within }, locationId) => Boolean(within?.includes(locationId));

/**
 * Where a character goes with one step
 * @param {{ movement: string, within: number[]|null }} consequence
 * @param {number} from - Where the character is, which can also be out of `within`
 * @param {number} target - Where the main character is
 * @param {(locationId: number) => number[]} getExits - The locations where the exits of a location lead
 * @param {(count: number) => number} choose - Returns a random whole number from 0 to count - 1
 * @returns {number|null} The id of a location next to `from`, or null if the character stays there
 */
function findNextLocation({ movement, within }, from, target, getExits, choose) {
  const getNext = (locationId) =>
    [...new Set(getExits(locationId))].filter((id) => id !== locationId && (!within || within.includes(id)));

  if (movement === WANDER) {
    const next = getNext(from);
    return next.length > 0 ? next[choose(next.length)] : null;
  }
  if (movement !== FOLLOW || from === target) return null;

  // the first step of the shortest way, by location: the nearest ones are visited first
  const firstSteps = new Map(getNext(from).map((id) => [id, id]));
  for (const [id, firstStep] of firstSteps) {
    if (id === target) return firstStep;
    for (const next of getNext(id)) {
      if (next !== from && !firstSteps.has(next)) firstSteps.set(next, firstStep);
    }
  }
  return null;
}

exports.MOVEMENTS = MOVEMENTS;
exports.checkMovement = checkMovement;
exports.normalizeWithin = normalizeWithin;
exports.movesWithin = movesWithin;
exports.findNextLocation = findNextLocation;
