const { Word } = require("./word");
const { CharacterStatus } = require("./character-status");
const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { findAllEffective } = require("../abstractions/adb-inheriting-status-decorator");

class CharacterStatusPossibilityDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterStatusPossibility";
  }

  definition() {
    let columns = super.definition();

    columns.possible = DataTypes.BOOLEAN;
    columns.important = DataTypes.BOOLEAN;
    columns.feedback = DataTypes.TEXT;
    columns.negated = DataTypes.BOOLEAN;

    return columns;
  }
}

// Define entity
const CharacterStatusPossibility = new CharacterStatusPossibilityDefinition().createTable();

/** Those of the current status, also the inherited ones */
CharacterStatusPossibility.findAllByCharacter = (character) => {
  return findAllEffective(CharacterStatusPossibility, "StatusId", "ActionId", character.getStatus());
};

// Define associations
CharacterStatusPossibility.belongsTo(CharacterStatus, { as: "Status" });
CharacterStatusPossibility.belongsTo(Word, { as: "Action" });

// Decorate with additional operations

exports.CharacterStatusPossibility = CharacterStatusPossibility;
