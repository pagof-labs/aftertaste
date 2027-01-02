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
    columns.contents = DataTypes.STRING; // of a container: see ACCESS in containers.js. Null inherits
    columns.light = DataTypes.BOOLEAN; // whether it gives light: see light.js. Null inherits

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
