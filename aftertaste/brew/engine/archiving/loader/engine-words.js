// relative to the pages and to the worker, which are in the same folder: it is not always the root of the site
const RESERVED_WORDS_URL = "resources/brew/reserved.json";

/**
 * The reserved words which the code refers to by their text, by section of reserved.json. The builder does not let the
 * user rename or delete them. A new executor for a built-in word must be added here too: see the resolvers in
 * processing/execution/. を is in processing/parsing/word-mapping.js, and に in two-action-put.js.
 */
const ENGINE_WORDS = Object.freeze({
  commands: ["dump", "inventory", "load", "look", "memory", "quit", "restart", "save", "stats"],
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
  oneActions: ["examine", "open", "close", "take", "drop"],
  twoActions: ["put"],
  prepositions: ["in", "on"],
  particles: ["を", "に"],
});

/** What a story needs for its containers. The older ones do not have all these words: see addContainerWords */
const CONTAINER_WORDS = Object.freeze(["put", "in", "on", "に"]);

/** Sections where a new word would do nothing, because it has no executor. The others have a generic one. */
const CLOSED_SECTIONS = Object.freeze(["commands", "directions", "directionActions"]);

exports.RESERVED_WORDS_URL = RESERVED_WORDS_URL;
exports.ENGINE_WORDS = ENGINE_WORDS;
exports.CONTAINER_WORDS = CONTAINER_WORDS;
exports.CLOSED_SECTIONS = CLOSED_SECTIONS;
