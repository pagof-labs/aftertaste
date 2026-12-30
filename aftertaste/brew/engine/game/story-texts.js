const { Variable } = require("../adb/entities/variable");
const { fillPlaceholders } = require("../utils/variable-names");
const story = require("./story");

/** What the game computes, as the variables of the story: see AUTOMATIC_VARIABLES of variable-names.js */
const getAutomaticVariables = () => [
  { name: "location", value: story.getMainCharacter()?.getLocation()?.name ?? "" },
  { name: "turns", value: story.turns },
];

// The variables of the story come first, because an older one can have the name of an automatic one

/** A text of the story, with the values of the variables instead of their names: see variable-names.js */
exports.fillValues = (text) => fillPlaceholders(text, [...Variable.findAll(), ...getAutomaticVariables()]);

/** The same without the turns, which are different after each command: to know if anything else has changed */
exports.fillValuesExceptTurns = (text) =>
  fillPlaceholders(text, [...Variable.findAll(), ...getAutomaticVariables().filter(({ name }) => name !== "turns")]);
