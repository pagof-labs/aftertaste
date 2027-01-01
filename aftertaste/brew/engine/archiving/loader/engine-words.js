// relative to the pages and to the worker, which are in the same folder: it is not always the root of the site
const RESERVED_WORDS_URL = "resources/brew/reserved.json";

/**
 * The reserved words which the code refers to by their text, by section of reserved.json. The builder does not let the
 * user rename or delete them. A new executor for a built-in word must be added here too: see the resolvers in
 * processing/execution/. を is in processing/parsing/word-mapping.js, に in two-action-put.js and two-action-give.js, and から in
 * one-action-from-dispatch-executor.js.
 */
const ENGINE_WORDS = Object.freeze({
  commands: ["dump", "inventory", "load", "look", "memory", "quit", "restart", "save", "score", "stats"],
  directions: [
    "north",
    "northeast",
    "east",
    "southeast",
    "south",
    "southwest",
    "west",
    "northwest",
    "up",
    "down",
  ],
  directionActions: ["go", "fly"],
  zeroActions: ["wait"],
  oneActions: ["examine", "open", "close", "take", "drop"],
  twoActions: ["put", "give"],
  prepositions: ["in", "on", "from", "to"],
  particles: ["を", "に", "から"],
});

/** What a story needs for its containers. The older ones do not have all these words: see addReservedWords */
const CONTAINER_WORDS = Object.freeze(["put", "in", "on", "from", "に", "から"]);

/** The same for the variables which can be taken and dropped */
const AMOUNT_WORDS = Object.freeze(["take", "drop", "give", "to", "に"]);

/** The same for what happens when a turn passes */
const TIME_WORDS = Object.freeze(["wait"]);

/** The same for its score */
const SCORE_WORDS = Object.freeze(["score"]);

/** Sections where a new word would do nothing, because it has no executor. The others have a generic one. */
const CLOSED_SECTIONS = Object.freeze(["commands", "directions", "directionActions"]);

exports.RESERVED_WORDS_URL = RESERVED_WORDS_URL;
exports.ENGINE_WORDS = ENGINE_WORDS;
exports.CONTAINER_WORDS = CONTAINER_WORDS;
exports.AMOUNT_WORDS = AMOUNT_WORDS;
exports.TIME_WORDS = TIME_WORDS;
exports.SCORE_WORDS = SCORE_WORDS;
exports.CLOSED_SECTIONS = CLOSED_SECTIONS;
