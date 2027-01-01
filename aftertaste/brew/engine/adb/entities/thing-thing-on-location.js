const { Location } = require("./location");
const { ThingStatus } = require("./thing-status");
const { Word } = require("./word");
const { LocationStatus } = require("./location-status");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBTwoActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class ThingThingOnLocationDefinition extends ADBEntityDefinition {
  tableName() {
    return "ThingThingOnLocation";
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
const ThingThingOnLocation = new ThingThingOnLocationDefinition().createTable();

// Define associations
ThingThingOnLocation.belongsTo(Word, { as: "Action" });
ThingThingOnLocation.belongsTo(ThingStatus, { as: "ComplementStatus" });
ThingThingOnLocation.belongsTo(Word, { as: "Preposition" });
ThingThingOnLocation.belongsTo(ThingStatus, { as: "SupplementStatus" });
ThingThingOnLocation.belongsTo(LocationStatus, { as: "BeforeStatus" });
ThingThingOnLocation.belongsTo(LocationStatus, { as: "AfterStatus" });
ThingThingOnLocation.belongsTo(Location, { as: "ToLocation" });
ThingThingOnLocation.belongsTo(TextGroup, { as: "Transition" });
ThingThingOnLocation.belongsTo(TextGroup, { as: "Finale" });

exports.ThingThingOnLocation = ThingThingOnLocation;
