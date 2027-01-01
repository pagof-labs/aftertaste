const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { ADBTwoActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");
const { Location } = require("./location");
const { TextGroup } = require("./text-group");
const { ThingStatus } = require("./thing-status");
const { Word } = require("./word");

class ThingThingOnThingDefinition extends ADBEntityDefinition {
  tableName() {
    return "ThingThingOnThing";
  }

  definition() {
    let columns = super.definition();

    columns.afterVisibility = DataTypes.BOOLEAN;
    columns.afterText = DataTypes.TEXT;
    columns.negated = DataTypes.BOOLEAN;
    columns.anyStatus = DataTypes.BOOLEAN;
    columns.anySupplementStatus = DataTypes.BOOLEAN;
    addConditionColumns(columns);
    columns.ActionId = DataTypes.INTEGER;
    columns.PrepositionId = DataTypes.INTEGER;
    columns.ComplementStatusId = DataTypes.INTEGER;
    columns.SupplementStatusId = DataTypes.INTEGER;
    columns.BeforeStatusId = DataTypes.INTEGER;
    columns.AfterStatusId = DataTypes.INTEGER;
    columns.TransitionId = DataTypes.INTEGER;
    columns.FinaleId = DataTypes.INTEGER;

    return columns;
  }

  decorators() {
    let decorators = super.decorators();

    decorators.push(ADBTwoActionConsequenceEntityDecorator);

    return decorators;
  }
}

// Define entity
const ThingThingOnThing = new ThingThingOnThingDefinition().createTable();

// Define associations
ThingThingOnThing.belongsTo(Word, { as: "Action" });
ThingThingOnThing.belongsTo(ThingStatus, { as: "ComplementStatus" });
ThingThingOnThing.belongsTo(Word, { as: "Preposition" });
ThingThingOnThing.belongsTo(ThingStatus, { as: "SupplementStatus" });
ThingThingOnThing.belongsTo(ThingStatus, { as: "BeforeStatus" });
ThingThingOnThing.belongsTo(ThingStatus, { as: "AfterStatus" });
ThingThingOnThing.belongsTo(Location, { as: "ToLocation" });
ThingThingOnThing.belongsTo(TextGroup, { as: "Transition" });
ThingThingOnThing.belongsTo(TextGroup, { as: "Finale" });

exports.ThingThingOnThing = ThingThingOnThing;
