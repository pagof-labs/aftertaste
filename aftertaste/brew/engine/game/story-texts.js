const { Variable } = require("../adb/entities/variable");
const { fillPlaceholders } = require("../utils/variable-names");
const story = require("./story");

/** What the game computes, as the variables of the story: see AUTOMATIC_VARIABLES of variable-names.js */
const getAutomaticVariables = () => [
  { name: "location", value: story.getMainCharacter()?.getLocation()?.name ?? "" },
  { name: "turns", value: story.turns, words: story.automaticWords.turns },
  { name: "chance", value: story.chance, words: story.automaticWords.chance },
];

// The variables of the story come first, because an older one can have the name of an automatic one

/** A text of the story, with the values of the variables instead of their names: see variable-names.js */
exports.fillValues = (text) => fillPlaceholders(text, [...Variable.findAll(), ...getAutomaticVariables()]);

/**
 * The same without what is different after each command, as the random numbers: to know if anything else has changed. The words
 * for the turns stay the same for many commands, so they count
 */
exports.fillStableValues = (text) => {
  const automatic = getAutomaticVariables()
    .filter(({ name }) => name !== "chance")
    .map((variable) => (variable.name === "turns" ? { ...variable, onlyWords: true } : variable));
  return fillPlaceholders(text, [...Variable.findAll(), ...automatic], { keepRandom: true });
};
