const { Location } = require("./location");
const { ThingStatus } = require("./thing-status");
const { Word } = require("./word");
const { LocationStatus } = require("./location-status");
const { CharacterStatus } = require("./character-status");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBTwoActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class ThingCharacterOnLocationDefinition extends ADBEntityDefinition {
  tableName() {
    return "ThingCharacterOnLocation";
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
const ThingCharacterOnLocation = new ThingCharacterOnLocationDefinition().createTable();

// Define associations
ThingCharacterOnLocation.belongsTo(Word, { as: "Action" });
ThingCharacterOnLocation.belongsTo(ThingStatus, { as: "ComplementStatus" });
ThingCharacterOnLocation.belongsTo(Word, { as: "Preposition" });
ThingCharacterOnLocation.belongsTo(CharacterStatus, { as: "SupplementStatus" });
ThingCharacterOnLocation.belongsTo(LocationStatus, { as: "BeforeStatus" });
ThingCharacterOnLocation.belongsTo(LocationStatus, { as: "AfterStatus" });
ThingCharacterOnLocation.belongsTo(Location, { as: "ToLocation" });
ThingCharacterOnLocation.belongsTo(TextGroup, { as: "Transition" });
ThingCharacterOnLocation.belongsTo(TextGroup, { as: "Finale" });

exports.ThingCharacterOnLocation = ThingCharacterOnLocation;
