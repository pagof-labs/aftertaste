const { Word } = require("./word");
const { LocationStatus } = require("./location-status");
const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { findAllEffective } = require("../abstractions/adb-inheriting-status-decorator");

class LocationStatusPossibilityDefinition extends ADBEntityDefinition {
  tableName() {
    return "LocationStatusPossibility";
  }

  definition() {
    let columns = super.definition();

    columns.possible = DataTypes.BOOLEAN;
    columns.important = DataTypes.BOOLEAN;
    columns.feedback = DataTypes.TEXT;
    columns.negated = DataTypes.BOOLEAN;
    columns.ActionId = DataTypes.INTEGER;
    columns.StatusId = DataTypes.INTEGER;

    return columns;
  }
}

// Define entity
const LocationStatusPossibility = new LocationStatusPossibilityDefinition().createTable();

// Define associations
LocationStatusPossibility.belongsTo(Word, { as: "Action" });
LocationStatusPossibility.belongsTo(LocationStatus, { as: "Status" });

// Decorate with additional operations

/** Those of the current status, also the inherited ones */
LocationStatusPossibility.findAllByLocation = (location) => {
  return findAllEffective(LocationStatusPossibility, "StatusId", "ActionId", location.getStatus());
};

exports.LocationStatusPossibility = LocationStatusPossibility;
