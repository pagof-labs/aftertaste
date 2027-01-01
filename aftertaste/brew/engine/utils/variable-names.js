// The names of the variables, and their values in the texts of the story: "You have {money} coins", or "You are {health:word}"
// for the words of variable-words.js. "{money:change}" is how much it has just changed, only in the texts which the variable has for
// this. Shared by the worker and the page

const { parseRandom, readNumber } = require("./random-numbers");
const { findWords } = require("./variable-words");

const NAME = /^[\p{L}\p{M}\p{N}_]+$/u;
// the name of a variable, which can have ":word" or ":change" after it, or a random number
const PLACEHOLDER = /\{(?:([\p{L}\p{M}\p{N}_]+)(:word|:change)?|(random\s*\([^{}()]*\)))\}/giu;

const isVariableName = (name) => NAME.test(name);

/** Upper and lower case are the same, as in the other names */
const isSameVariable = (a, b) => a.toLowerCase() === b.toLowerCase();

/**
 * The names of what the game computes, which can only be read. They are not entities: see story-texts.js. A story written before
 * they existed can have a variable with one of these names, which replaces the automatic one
 */
const AUTOMATIC_VARIABLES = Object.freeze(["location", "turns", "chance"]);

const isAutomaticVariable = (name) => AUTOMATIC_VARIABLES.some((other) => isSameVariable(other, name));

/**
 * Normal variables, which the command "score" prints. Every story has them, because they are added when it is loaded: they
 * cannot be renamed or deleted
 */
const SCORE_VARIABLES = Object.freeze({ score: "score", max: "max_score" });

const isScoreVariable = (name) => Object.values(SCORE_VARIABLES).some((other) => isSameVariable(other, name));

/**
 * Writes the values in a text, and a new number for each random one. What is not the name of a variable stays as it is
 * @param {string|null} text
 * @param {Array<{ name: string, value: number|string, words?: Object[], onlyWords?: boolean, change?: number }>} variables - If
 *   two have the same name, the first one is used. One without words for its value shows the value or, with `onlyWords`, stays as
 *   it is written. ":change" stays as it is written without a `change`
 * @param {Object} [options]
 * @param {boolean} [options.keepRandom] - Whether the random numbers stay as they are written
 */
function fillPlaceholders(text, variables, { keepRandom = false } = {}) {
  if (!text?.includes("{")) return text;
  return text.replace(PLACEHOLDER, (all, name, suffix, random) => {
    if (random) return keepRandom || !parseRandom(random) ? all : String(readNumber(random));
    const variable = variables.find((other) => isSameVariable(other.name, name));
    if (!variable) return all;
    if (suffix?.toLowerCase() === ":change") return String(variable.change ?? all);
    const found = suffix ? findWords(variable.words, variable.value) : undefined;
    return found ?? (variable.onlyWords ? all : String(variable.value));
  });
}

const renamePlaceholders = (text, from, to) =>
  text.replace(PLACEHOLDER, (all, name, suffix = "") =>
    name && isSameVariable(name, from) ? `{${to}${suffix}}` : all,
  );

/** Whether a text has the value of a variable */
const hasPlaceholder = (text, name) =>
  [...(text ?? "").matchAll(PLACEHOLDER)].some(([, other]) => other && isSameVariable(other, name));

/** The names between braces which are not those of a variable, each one only once */
function findUnknownPlaceholders(text, variables) {
  const names = [...(text ?? "").matchAll(PLACEHOLDER)].map(([, name, , random]) => name ?? random);
  return [...new Set(names)].filter(
    (name) => !parseRandom(name) && !variables.some((variable) => isSameVariable(variable.name, name)),
  );
}

exports.isVariableName = isVariableName;
exports.isSameVariable = isSameVariable;
exports.AUTOMATIC_VARIABLES = AUTOMATIC_VARIABLES;
exports.isAutomaticVariable = isAutomaticVariable;
exports.SCORE_VARIABLES = SCORE_VARIABLES;
exports.isScoreVariable = isScoreVariable;
exports.fillPlaceholders = fillPlaceholders;
exports.renamePlaceholders = renamePlaceholders;
exports.hasPlaceholder = hasPlaceholder;
exports.findUnknownPlaceholders = findUnknownPlaceholders;
