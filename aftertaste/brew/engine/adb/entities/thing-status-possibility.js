const { Word } = require("./word");
const { ThingStatus } = require("./thing-status");
const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");

class ThingStatusPossibilityDefinition extends ADBEntityDefinition {
  tableName() {
    return "ThingStatusPossibility";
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
const ThingStatusPossibility = new ThingStatusPossibilityDefinition().createTable();

// Define associations
ThingStatusPossibility.belongsTo(ThingStatus, { as: "Status" });
ThingStatusPossibility.belongsTo(Word, { as: "Action" });

// Decorate with additional operations

exports.ThingStatusPossibility = ThingStatusPossibility;
