// Where the exits leave the boxes of the map, and the curves which connect them. The y axis goes down, as on the screen

import { BOX as BOX_UNITS } from "../../../../../../aftertaste/core/ui/ipc-handlers/entities/location-layout.js";

export const GRID = 20;

// With these sizes all the spots are on the grid too
export const BOX = { width: BOX_UNITS.width * GRID, height: BOX_UNITS.height * GRID };

/** A box is often exactly over another one: each layer above is shifted, or they would be covered */
export const LAYER_SHIFT = { x: 2 * GRID, y: -2 * GRID };

const DIAGONAL = Math.SQRT1_2;

/** How the exits leave the box in each direction, as unit vectors. Up and down have a spot on the top and bottom sides */
export const VECTORS = {
  north: { x: 0, y: -1 },
  northeast: { x: DIAGONAL, y: -DIAGONAL },
  east: { x: 1, y: 0 },
  southeast: { x: DIAGONAL, y: DIAGONAL },
  south: { x: 0, y: 1 },
  southwest: { x: -DIAGONAL, y: DIAGONAL },
  west: { x: -1, y: 0 },
  northwest: { x: -DIAGONAL, y: -DIAGONAL },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};

// Up is between north and northeast, and down between southwest and south, with room for the badges with the verbs
const SPOT_X = { up: BOX.width - 2 * GRID, down: 2 * GRID };

const LINE_GAP = 12; // in the middle, where the lines of the statuses are most apart
const STUB_LENGTH = -LAYER_SHIFT.y; // until the border of the box in the same place of the other layer
const SPOT_AREA = 8; // how far from a spot the mouse still uses it
const LOOP_RADIUS = 14;
const LOOP_GAP = 6; // the distance between the arrows is twice as much
const BADGE_GAP = 6;
const MIN_REACH = 50; // how far a curve goes straight, more or less, before it turns
const SIDE_MARGIN = 40;
const MAX_BACKWARDS = -0.5; // the cosine of the angle over which a curve has to go around the box

const add = (a, b, factor = 1) => ({ x: a.x + b.x * factor, y: a.y + b.y * factor });
const dot = (a, b) => a.x * b.x + a.y * b.y;
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** The spot of a direction, from the top left corner of the box: the middle of a side, or a corner, except up and down */
export function getSpot(direction) {
  const { x, y } = VECTORS[direction];
  return { x: SPOT_X[direction] ?? (BOX.width * (1 + Math.sign(x))) / 2, y: (BOX.height * (1 + Math.sign(y))) / 2 };
}

/** Divides a cubic Bézier curve in two halves */
function split([a, b, c, d]) {
  const ab = middle(a, b);
  const bc = middle(b, c);
  const cd = middle(c, d);
  const abc = middle(ab, bc);
  const bcd = middle(bc, cd);
  const center = middle(abc, bcd);
  return [
    [a, ab, abc, center],
    [center, bcd, cd, d],
  ];
}

/**
 * The curve between two spots, which leaves each of them in its direction.
 * @returns {Array} its two halves, each with the 4 points of a cubic Bézier curve
 */
export function createCurve(source, sourceDirection, target, targetDirection) {
  const leaving = VECTORS[sourceDirection];
  const arriving = VECTORS[targetDirection];
  const distance = Math.hypot(target.x - source.x, target.y - source.y);
  const towards = distance > 0 ? add({ x: 0, y: 0 }, add(target, source, -1), 1 / distance) : { x: 1, y: 0 };
  // 1 if the spots face each other. Then the curve does not turn, and with a minimum it could double back on itself
  const alignment = Math.min(dot(leaving, towards), -dot(arriving, towards));
  const reach = Math.max(MIN_REACH * (1 - Math.max(0, alignment)), distance * 0.4);

  if (alignment >= MAX_BACKWARDS) {
    return split([source, add(source, leaving, reach), add(target, arriving, reach), target]);
  }

  // It leaves or arrives on the wrong side, so it passes next to the boxes instead of through them
  let side = { x: -towards.y, y: towards.x };
  const preference = dot(side, add(leaving, arriving));
  if (preference < -0.01 || (Math.abs(preference) <= 0.01 && side.x < 0)) side = { x: -side.x, y: -side.y };
  const halfBox = (Math.abs(side.x) * BOX.width + Math.abs(side.y) * BOX.height) / 2;
  const center = add(middle(source, target), side, halfBox + SIDE_MARGIN);
  const turn = Math.min(reach, 90);
  return [
    [source, add(source, leaving, turn), add(center, towards, -turn), center],
    [center, add(center, towards, turn), add(target, arriving, turn), target],
  ];
}

// How much each point of the lines is moved. A curve in two parts has the same shape as one in a single part: these are the
// values which split() gives. The middle of a curve is moved by 3/4 of its control points
const SEPARATION = {
  1: [[0, 4 / 3, 4 / 3, 0]],
  2: [
    [0, 2 / 3, 1, 1],
    [1, 1, 2 / 3, 0],
  ],
};

/**
 * Separates a part of a curve in more lines, which are together at its ends.
 * @param {Array} parts - Consecutive cubic Bézier curves: one half, or both for lines which are apart also in the middle
 * @returns {Array} the parts of each line
 */
export function separate(parts, count) {
  const start = parts[0][0];
  const end = parts.at(-1)[3];
  const length = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  const side = { x: -(end.y - start.y) / length, y: (end.x - start.x) / length };
  return Array.from({ length: count }, (_, index) => {
    const offset = (index - (count - 1) / 2) * LINE_GAP;
    return parts.map((points, part) =>
      points.map((point, i) => add(point, side, offset * SEPARATION[parts.length][part][i])),
    );
  });
}

export const toPath = ([a, b, c, d]) => `M${a.x},${a.y} C${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`;

/** The circle of an exit which leads to its own location: it touches the spot. Those of more statuses are one in the other */
export function createLoop(spot, direction, index = 0) {
  const radius = LOOP_RADIUS + index * LOOP_GAP;
  return { ...add(spot, VECTORS[direction], radius), radius };
}

/**
 * Where the badges with the verbs of a direction are: next to its spot, outside the box and after the loops and the stubs.
 * @param {number} loops - How many circles are on the spot
 * @param {boolean} hasStubs - Whether there are stubs on the spot: see createStubs
 * @returns {{ x: number, y: number, shiftX: number, shiftY: number }} a point, from the top left corner of the box, and how
 *   much of their own size the badges are moved from there, so that they do not cover the box
 */
export function getBadgePlace(direction, loops = 0, hasStubs = false) {
  const vector = VECTORS[direction];
  const loopSize = loops > 0 ? 2 * (LOOP_RADIUS + (loops - 1) * LOOP_GAP) : 0;
  const { x, y } = add(getSpot(direction), vector, Math.max(loopSize, hasStubs ? STUB_LENGTH : 0) + BADGE_GAP);
  return { x, y, shiftX: (Math.sign(vector.x) - 1) / 2, shiftY: (Math.sign(vector.y) - 1) / 2 };
}

/** The points of an arrow with its center in a point, towards a unit vector */
function createArrow(center, vector, isWide) {
  const length = 12;
  const halfWidth = isWide ? 7.5 : 5;
  const side = { x: -vector.y, y: vector.x };
  const base = add(center, vector, -length / 2);
  return [add(center, vector, length / 2), add(base, side, halfWidth), add(base, side, -halfWidth)];
}

/**
 * The short lines of the exits up or down which lead to another layer, one for each status: they are together at the spot,
 * which is the origin, and at their end
 * @returns {Array<{ line: Array, area: Object }>} the two parts of each line, and the rectangle which the mouse can use,
 *   after the spot
 */
export function createStubs(direction, count) {
  const vector = VECTORS[direction];
  // as the half of a line which has a way back
  const end = { x: 0, y: vector.y * STUB_LENGTH * 2 };
  const [half] = createCurve({ x: 0, y: 0 }, direction, end, direction === "up" ? "down" : "up");
  const lines = separate([half], count).map(([points]) => split(points));
  return lines.map((line) => ({
    line,
    area: {
      x: line[0][3].x - LINE_GAP / 2,
      y: vector.y < 0 ? -STUB_LENGTH : SPOT_AREA,
      width: LINE_GAP,
      height: STUB_LENGTH - SPOT_AREA,
    },
  }));
}

const MARK_SIZE = 6; // as the spots of the boxes
const HALF_BORDER = 1; // of the boxes: the spots are in the middle of it

/**
 * The square at the end of a line which leads to another layer, where the box does not show its spots.
 * @param {string} [direction] - of the spot where the end is, if there is one
 */
export function createEndMark(point, direction) {
  const { x, y } = VECTORS[direction] ?? { x: 0, y: 0 };
  const center = add(point, { x: Math.sign(x), y: Math.sign(y) }, -HALF_BORDER);
  return { x: center.x - MARK_SIZE / 2, y: center.y - MARK_SIZE / 2, width: MARK_SIZE, height: MARK_SIZE };
}

/** The arrow in the middle of a line, which has two parts, towards its end */
export function createLineArrow([first, second], isWide = false) {
  const [before, after] = [first[2], second[1]];
  const distance = Math.hypot(after.x - before.x, after.y - before.y) || 1;
  return createArrow(first[3], { x: (after.x - before.x) / distance, y: (after.y - before.y) / distance }, isWide);
}

/** The arrow of a loop, clockwise, in the point which is opposite to the spot */
export function createLoopArrow({ x, y, radius }, direction, isWide = false) {
  const vector = VECTORS[direction];
  return createArrow(add({ x, y }, vector, radius), { x: -vector.y, y: vector.x }, isWide);
}

export const toPoints = (points) => points.map(({ x, y }) => `${x},${y}`).join(" ");
