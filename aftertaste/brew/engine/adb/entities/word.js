const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { i18n } = require("../../../../core/i18n");
const { KIND_FLAGS } = require("../word-kinds");

const WordType = Object.freeze({
  command: "command",
  direction: "direction",
  _d_action: "_d_action",
  _0_action: "_0_action",
  _1_action: "_1_action",
  _2_action: "_2_action",
  entity: "entity",
  name: "name",
  number: "number",
  preposition: "preposition",
  particle: "particle",
  stop_word: "stop_word",
});

/** The kinds of the names: see word-kinds.js */
const WordEntityType = Object.freeze({
  character: "character",
  location: "location",
  thing: "thing",
  variable: "variable",
});

const WordPosition = Object.freeze({
  inventory: "inventory",
  location: "location",
});

class WordDefinition extends ADBEntityDefinition {
  tableName() {
    return "Word";
  }

  definition() {
    let columns = super.definition();

    columns.text = DataTypes.TEXT;
    columns.type = DataTypes.TEXT;
    for (const flag of Object.values(KIND_FLAGS)) columns[flag] = DataTypes.BOOLEAN;
    columns.complementPosition = DataTypes.TEXT;
    columns.supplementPosition = DataTypes.TEXT;
    columns.reserved = DataTypes.BOOLEAN;
    columns.protected = DataTypes.BOOLEAN;
    columns.builder_notes = DataTypes.TEXT;

    return columns;
  }
}

// Define entity
const Word = new WordDefinition().createTable();

// Define associations
Word.belongsTo(Word, { as: "Canonical" });

Word.findByText = (value) => {
  return Word.findAllByWhere({ text: value })[0] ?? null;
};

/**
 * Finds a word typed by the player. The exact one comes first, because "i" and "I" are different words. There can be others
 * with the same text, which are synonyms of other names: see names.js
 */
Word.findByTokens = (...tokens) => Word.findKnownByTokens(() => true, ...tokens);

/** The same, but only among the words which pass a test: see knowledge.js */
Word.findKnownByTokens = (isKnown, ...tokens) => {
  const text = tokens.join(i18n.__("_space"));
  const lowerCase = text.toLowerCase();
  const words = Word.findAll().filter((word) => word.text?.toLowerCase() === lowerCase && isKnown(word));
  return words.find((word) => word.text === text) ?? words[0] ?? null;
};

/**
 * The word of the name of an entity. The same text can also be a synonym of other names: the canonical word comes first
 * @param {string} kind - Of the entity: see word-kinds.js
 */
Word.findNameWord = (text, kind) => {
  const words = Word.findAllByWhere({ text, type: WordType.name, [KIND_FLAGS[kind]]: true });
  return words.find(({ id, CanonicalId }) => id === CanonicalId) ?? words[0] ?? null;
};

Word.prototype._getCanonical = Word.prototype.getCanonical;

Word.prototype.getCanonical = function () {
  if (this.id == this.CanonicalId) {
    return this;
  } else {
    return this._getCanonical();
  }
};

exports.WordType = WordType;
exports.WordEntityType = WordEntityType;
exports.WordPosition = WordPosition;
exports.Word = Word;
