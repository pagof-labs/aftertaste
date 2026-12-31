const { Variable } = require("../adb/entities/variable");
const { fillPlaceholders } = require("../utils/variable-names");
const story = require("./story");

/** What the game computes, as the variables of the story: see AUTOMATIC_VARIABLES of variable-names.js */
const getAutomaticVariables = () => [
  { name: "location", value: story.getMainCharacter()?.getLocation()?.name ?? "" },
  { name: "turns", value: story.turns },
  { name: "chance", value: story.chance },
];

// The variables of the story come first, because an older one can have the name of an automatic one

/** A text of the story, with the values of the variables instead of their names: see variable-names.js */
exports.fillValues = (text) => fillPlaceholders(text, [...Variable.findAll(), ...getAutomaticVariables()]);

// They are different after each command
const CHANGING_VARIABLES = ["turns", "chance"];

/** The same without what is different after each command, as the random numbers: to know if anything else has changed */
exports.fillStableValues = (text) => {
  const automatic = getAutomaticVariables().filter(({ name }) => !CHANGING_VARIABLES.includes(name));
  return fillPlaceholders(text, [...Variable.findAll(), ...automatic], { keepRandom: true });
};
