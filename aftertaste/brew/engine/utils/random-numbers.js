// The random numbers which the author writes instead of a number: "random(1, 6)", or "random(6)" for 1 to 6, both ends included.
// They are saved as they are written, and each use is a new roll. Shared by the worker and the page

const RANDOM = /^\s*random\s*\(\s*(-?\d+)\s*(?:,\s*(-?\d+)\s*)?\)\s*$/i;

/** @returns {{ min: number, max: number }|null} null if it is not a random number, or if its ends are wrong */
function parseRandom(text) {
  const match = typeof text === "string" ? text.match(RANDOM) : null;
  if (!match) return null;
  const [min, max] = match[2] === undefined ? [1, Number(match[1])] : [Number(match[1]), Number(match[2])];
  const isValid =
    Number.isSafeInteger(min) && Number.isSafeInteger(max) && min <= max && Number.isSafeInteger(max - min + 1);
  return isValid ? { min, max } : null;
}

/** The same random number, always written in the same way. What is not one stays as it is */
function normalizeRandom(text) {
  const range = parseRandom(text);
  return range ? `random(${range.min}, ${range.max})` : text;
}

const roll = ({ min, max }) => min + Math.floor(Math.random() * (max - min + 1));

/** Whether it is a whole number or a random one */
const isNumberValid = (value) => Number.isSafeInteger(value) || parseRandom(value) !== null;

/** The number to use now: a new one each time, if it is random */
const readNumber = (value) => (typeof value === "string" ? roll(parseRandom(value)) : value);

/** The automatic variable `chance`. 60 can be divided exactly in 2, 3, 4, 5 and 6 parts */
const rollChance = () => roll({ min: 1, max: 60 });

/** A whole number from 0 to count - 1 */
const chooseIndex = (count) => roll({ min: 0, max: count - 1 });

exports.chooseIndex = chooseIndex;
exports.parseRandom = parseRandom;
exports.normalizeRandom = normalizeRandom;
exports.isNumberValid = isNumberValid;
exports.readNumber = readNumber;
exports.rollChance = rollChance;
