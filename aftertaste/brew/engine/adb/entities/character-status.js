const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { TextGroup } = require("./text-group");

class CharacterStatusDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterStatus";
  }

  definition() {
    let columns = super.definition();

    columns.label = DataTypes.TEXT;
    columns.brief = DataTypes.TEXT;
    // how the character is called in a location description ("A guard") and in the replies to commands ("the guard")
    columns.presence = DataTypes.TEXT;
    columns.reference = DataTypes.TEXT;
    columns.description = DataTypes.TEXT;
    columns.light = DataTypes.BOOLEAN; // whether it gives light: see light.js. Null inherits

    return columns;
  }
}

// Define entity
const CharacterStatus = new CharacterStatusDefinition().createTable();

// Define associations
// see also Character
CharacterStatus.belongsTo(TextGroup, { as: "Transition" });
CharacterStatus.belongsTo(TextGroup, { as: "Finale" });

// Decorate with additional operations

exports.CharacterStatus = CharacterStatus;
