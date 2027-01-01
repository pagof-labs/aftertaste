const { Location } = require("./location");
const { Word } = require("./word");
const { LocationStatus } = require("./location-status");
const { CharacterStatus } = require("./character-status");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBTwoActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class CharacterCharacterOnLocationDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterCharacterOnLocation";
  }

  definition() {
    let columns = super.definition();

    columns.afterText = DataTypes.TEXT;
    columns.negated = DataTypes.BOOLEAN;
    columns.anyStatus = DataTypes.BOOLEAN;
    columns.anySupplementStatus = DataTypes.BOOLEAN;
    addConditionColumns(columns);

    return columns;
  }

  decorators() {
    let decorators = super.decorators();

    decorators.push(ADBTwoActionConsequenceEntityDecorator);

    return decorators;
  }
}

// Define entity
const CharacterCharacterOnLocation = new CharacterCharacterOnLocationDefinition().createTable();

// Define associations
CharacterCharacterOnLocation.belongsTo(Word, { as: "Action" });
CharacterCharacterOnLocation.belongsTo(CharacterStatus, { as: "ComplementStatus" });
CharacterCharacterOnLocation.belongsTo(Word, { as: "Preposition" });
CharacterCharacterOnLocation.belongsTo(CharacterStatus, { as: "SupplementStatus" });
CharacterCharacterOnLocation.belongsTo(LocationStatus, { as: "BeforeStatus" });
CharacterCharacterOnLocation.belongsTo(LocationStatus, { as: "AfterStatus" });
CharacterCharacterOnLocation.belongsTo(Location, { as: "ToLocation" });
CharacterCharacterOnLocation.belongsTo(TextGroup, { as: "Transition" });
CharacterCharacterOnLocation.belongsTo(TextGroup, { as: "Finale" });

exports.CharacterCharacterOnLocation = CharacterCharacterOnLocation;
