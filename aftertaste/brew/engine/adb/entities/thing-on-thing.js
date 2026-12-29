const { Location } = require("./location");
const { ThingStatus } = require("./thing-status");
const { Word } = require("./word");
const { TextGroup } = require("./text-group");
const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { ADBOneActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class ThingOnThingDefinition extends ADBEntityDefinition {
  tableName() {
    return "ThingOnThing";
  }

  definition() {
    let columns = super.definition();

    columns.afterVisibility = DataTypes.BOOLEAN;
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
const ThingOnThing = new ThingOnThingDefinition().createTable();

// Define associations
ThingOnThing.belongsTo(Word, { as: "Action" });
ThingOnThing.belongsTo(ThingStatus, { as: "ComplementStatus" });
ThingOnThing.belongsTo(ThingStatus, { as: "BeforeStatus" });
ThingOnThing.belongsTo(ThingStatus, { as: "AfterStatus" });
ThingOnThing.belongsTo(Location, { as: "ToLocation" });
ThingOnThing.belongsTo(TextGroup, { as: "Transition" });
ThingOnThing.belongsTo(TextGroup, { as: "Finale" });

exports.ThingOnThing = ThingOnThing;
