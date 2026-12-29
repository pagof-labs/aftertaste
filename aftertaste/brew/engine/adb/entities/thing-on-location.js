const { LocationStatus } = require("./location-status");
const { ThingStatus } = require("./thing-status");
const { Word } = require("./word");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { ADBOneActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");
const { DataTypes } = require("../../../../adb/adb");

class ThingOnLocationDefinition extends ADBEntityDefinition {
  tableName() {
    return "ThingOnLocation";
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
const ThingOnLocation = new ThingOnLocationDefinition().createTable();

// Define associations
ThingOnLocation.belongsTo(Word, { as: "Action" });
ThingOnLocation.belongsTo(ThingStatus, { as: "ComplementStatus" });
ThingOnLocation.belongsTo(LocationStatus, { as: "BeforeStatus" });
ThingOnLocation.belongsTo(LocationStatus, { as: "AfterStatus" });
ThingOnLocation.belongsTo(TextGroup, { as: "Transition" });
ThingOnLocation.belongsTo(TextGroup, { as: "Finale" });

exports.ThingOnLocation = ThingOnLocation;
