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

class CharacterThingOnLocationDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterThingOnLocation";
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
const CharacterThingOnLocation = new CharacterThingOnLocationDefinition().createTable();

// Define associations
CharacterThingOnLocation.belongsTo(Word, { as: "Action" });
CharacterThingOnLocation.belongsTo(CharacterStatus, { as: "ComplementStatus" });
CharacterThingOnLocation.belongsTo(Word, { as: "Preposition" });
CharacterThingOnLocation.belongsTo(ThingStatus, { as: "SupplementStatus" });
CharacterThingOnLocation.belongsTo(LocationStatus, { as: "BeforeStatus" });
CharacterThingOnLocation.belongsTo(LocationStatus, { as: "AfterStatus" });
CharacterThingOnLocation.belongsTo(Location, { as: "ToLocation" });
CharacterThingOnLocation.belongsTo(TextGroup, { as: "Transition" });
CharacterThingOnLocation.belongsTo(TextGroup, { as: "Finale" });

exports.CharacterThingOnLocation = CharacterThingOnLocation;
