// What a word can name: the same one can be the name of a location, of a thing, of a character and of a variable. Shared by the game and
// the builder

/** The columns of the words, by kind of entity. In the order of the replies about what is not here */
const KIND_FLAGS = Object.freeze({
  thing: "isThing",
  location: "isLocation",
  // what can be taken and dropped: see amounts.js
  variable: "isVariable",
  character: "isCharacter",
});

const KINDS = Object.freeze(Object.keys(KIND_FLAGS));

const hasKind = (word, kind) => Boolean(word[KIND_FLAGS[kind]]);

/** What a word can name. None if it is not a name, or if the author did not choose it */
const getKinds = (word) => KINDS.filter((kind) => hasKind(word, kind));

/** The values of the columns for these kinds */
const getKindFlags = (kinds) => Object.fromEntries(KINDS.map((kind) => [KIND_FLAGS[kind], kinds.includes(kind)]));

exports.KIND_FLAGS = KIND_FLAGS;
exports.KINDS = KINDS;
exports.hasKind = hasKind;
exports.getKinds = getKinds;
exports.getKindFlags = getKindFlags;
