const { CharacterStatus } = require("./character-status");
const { LocationStatus } = require("./location-status");
const { Word } = require("./word");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBOneActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class CharacterOnLocationDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterOnLocation";
  }

  definition() {
    let columns = super.definition();

    columns.afterText = DataTypes.TEXT;
    columns.negated = DataTypes.BOOLEAN;
    columns.anyStatus = DataTypes.BOOLEAN;
    addConditionColumns(columns);

    return columns;
  }

  decorators() {
    let decorators = super.decorators();

    decorators.push(ADBOneActionConsequenceEntityDecorator);

    return decorators;
  }
}

// Define entity
const CharacterOnLocation = new CharacterOnLocationDefinition().createTable();

// Define associations
CharacterOnLocation.belongsTo(Word, { as: "Action" });
CharacterOnLocation.belongsTo(CharacterStatus, { as: "ComplementStatus" });
CharacterOnLocation.belongsTo(LocationStatus, { as: "BeforeStatus" });
CharacterOnLocation.belongsTo(LocationStatus, { as: "AfterStatus" });
CharacterOnLocation.belongsTo(TextGroup, { as: "Transition" });
CharacterOnLocation.belongsTo(TextGroup, { as: "Finale" });

exports.CharacterOnLocation = CharacterOnLocation;
