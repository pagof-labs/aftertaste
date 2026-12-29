// The names of the things, the locations and the characters, for the game and for the builder. A name is what the player
// types, and is unique among the entities of the same type

/** The name to save. The dots become spaces, because the player does not type them */
const normalizeName = (name) => (name ?? "").replace(/[.\s]+/g, " ").trim();

const isSameName = (a, b) => normalizeName(a).toLowerCase() === normalizeName(b).toLowerCase();

exports.normalizeName = normalizeName;
exports.isSameName = isSameName;
