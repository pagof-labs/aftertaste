// The names of the variables, and their values in the texts of the story: "You have {money} coins". Shared by the worker and
// the page

const NAME = /^[\p{L}\p{M}\p{N}_]+$/u;
const PLACEHOLDER = /\{([\p{L}\p{M}\p{N}_]+)\}/gu;

const isVariableName = (name) => NAME.test(name);

/** Upper and lower case are the same, as in the other names */
const isSameVariable = (a, b) => a.toLowerCase() === b.toLowerCase();

/**
 * The names of what the game computes, which can only be read. They are not entities: see story-texts.js. A story written before
 * they existed can have a variable with one of these names, which replaces the automatic one
 */
const AUTOMATIC_VARIABLES = Object.freeze(["location", "turns"]);

const isAutomaticVariable = (name) => AUTOMATIC_VARIABLES.some((other) => isSameVariable(other, name));

/** Normal variables, which the command "score" prints */
const SCORE_VARIABLES = Object.freeze({ score: "score", max: "max_score" });

const isScoreVariable = (name) => Object.values(SCORE_VARIABLES).some((other) => isSameVariable(other, name));

/**
 * Writes the values in a text. What is not the name of a variable stays as it is
 * @param {string|null} text
 * @param {Array<{ name: string, value: number|string }>} variables - If two have the same name, the first one is used
 */
function fillPlaceholders(text, variables) {
  if (!text?.includes("{")) return text;
  return text.replace(PLACEHOLDER, (all, name) => {
    const variable = variables.find((other) => isSameVariable(other.name, name));
    return variable ? String(variable.value) : all;
  });
}

const renamePlaceholders = (text, from, to) =>
  text.replace(PLACEHOLDER, (all, name) => (isSameVariable(name, from) ? `{${to}}` : all));

/** The names between braces which are not those of a variable, each one only once */
function findUnknownPlaceholders(text, variables) {
  const names = [...(text ?? "").matchAll(PLACEHOLDER)].map(([, name]) => name);
  return [...new Set(names)].filter((name) => !variables.some((variable) => isSameVariable(variable.name, name)));
}

exports.isVariableName = isVariableName;
exports.isSameVariable = isSameVariable;
exports.AUTOMATIC_VARIABLES = AUTOMATIC_VARIABLES;
exports.isAutomaticVariable = isAutomaticVariable;
exports.SCORE_VARIABLES = SCORE_VARIABLES;
exports.isScoreVariable = isScoreVariable;
exports.fillPlaceholders = fillPlaceholders;
exports.renamePlaceholders = renamePlaceholders;
exports.findUnknownPlaceholders = findUnknownPlaceholders;
