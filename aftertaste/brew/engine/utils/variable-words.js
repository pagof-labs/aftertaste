// The words which a text can show instead of the number of a variable: "You are {health:word}". They are in `words` of the
// variable: null, or a list of ranges `{ from, to, text }` with both ends included, where a null end has no limit. Shared by the
// worker and the page. The steps of undo share the lists: replace them, never change them

/** The automatic variables which can have words, because they are numbers: they are in `automaticWords` of the story */
const AUTOMATIC_WITH_WORDS = Object.freeze(["turns", "chance"]);

const start = ({ from }) => from ?? -Infinity;
const end = ({ to }) => to ?? Infinity;
// not with a subtraction: two infinite numbers would give NaN
const sortRanges = (words) => words.toSorted((a, b) => (start(a) < start(b) ? -1 : start(a) > start(b) ? 1 : 0));

const isEndValid = (value) => value === null || Number.isSafeInteger(value);

/** The words for a number, or undefined if no range has it */
const findWords = (words, value) => words?.find((range) => start(range) <= value && value <= end(range))?.text;

/** How a range is shown to the author */
function describeRange({ from, to }) {
  if (from === null && to === null) return "any number";
  if (from === null) return `up to ${to}`;
  if (to === null) return `from ${from}`;
  return from === to ? String(from) : `${from} to ${to}`;
}

/** What is wrong with the words of a variable, or an empty string */
function getWordsError(words) {
  if (words === null || words === undefined) return "";
  if (!Array.isArray(words)) return "The words of a variable must be a list";
  for (const range of words) {
    if (!isEndValid(range?.from) || !isEndValid(range.to)) return "The ends of a range must be whole numbers, or empty";
    if (start(range) > end(range)) return `The range ${describeRange(range)} ends before it starts`;
    if (typeof range.text !== "string" || !range.text.trim()) return `The range ${describeRange(range)} has no words`;
    if (/[{}]/.test(range.text)) return "The words cannot have braces";
  }
  const sorted = sortRanges(words);
  const index = sorted.findIndex((range, i) => i > 0 && start(range) <= end(sorted[i - 1]));
  return index < 0 ? "" : `Two ranges overlap: ${describeRange(sorted[index - 1])}, and ${describeRange(sorted[index])}`;
}

/** The words as they are saved: in order, and null if there are none. They must be right */
const normalizeWords = (words) =>
  words?.length > 0 ? sortRanges(words.map(({ from, to, text }) => ({ from, to, text: text.trim() }))) : null;

/**
 * The words of the automatic variables, by name, without those which have none. Wrong ones are the same as missing ones
 * @returns {{ turns?: Object[], chance?: Object[] }}
 */
const normalizeAutomaticWords = (value) =>
  Object.fromEntries(
    AUTOMATIC_WITH_WORDS.map((name) => [name, getWordsError(value?.[name]) ? null : normalizeWords(value?.[name])]).filter(
      ([, words]) => words,
    ),
  );

/** The ranges without words between those which have them. The words must be right */
function findGaps(words) {
  const sorted = sortRanges(words ?? []);
  return sorted
    .slice(1)
    .map((range, i) => ({ from: end(sorted[i]) + 1, to: start(range) - 1 }))
    .filter(({ from, to }) => from <= to);
}

exports.AUTOMATIC_WITH_WORDS = AUTOMATIC_WITH_WORDS;
exports.findWords = findWords;
exports.describeRange = describeRange;
exports.getWordsError = getWordsError;
exports.normalizeWords = normalizeWords;
exports.normalizeAutomaticWords = normalizeAutomaticWords;
exports.findGaps = findGaps;
