const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");

class ThingStatusDefinition extends ADBEntityDefinition {
  tableName() {
    return "ThingStatus";
  }

  definition() {
    let columns = super.definition();

    columns.label = DataTypes.TEXT;
    columns.description = DataTypes.TEXT;

    return columns;
  }
}

// Define entity
const ThingStatus = new ThingStatusDefinition().createTable();

// Define associations
// see also Thing

// Decorate with additional operations
// see also Thing

exports.ThingStatus = ThingStatus;
