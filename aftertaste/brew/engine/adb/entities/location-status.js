const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { TextGroup } = require("./text-group");

class LocationStatusDefinition extends ADBEntityDefinition {
  tableName() {
    return "LocationStatus";
  }

  definition() {
    let columns = super.definition();

    columns.label = DataTypes.TEXT;
    columns.description = DataTypes.TEXT;
    // there is no image, also if the initial status has one
    columns.noImage = DataTypes.BOOLEAN;
    columns.dark = DataTypes.BOOLEAN; // see light.js. Null inherits
    columns.darkDescription = DataTypes.TEXT; // instead of the description, without a light

    return columns;
  }
}

// Define entity
const LocationStatus = new LocationStatusDefinition().createTable();

// Define associations
// see also Location
LocationStatus.belongsTo(TextGroup, { as: "Transition" });
LocationStatus.belongsTo(TextGroup, { as: "Finale" });

// Decorate with additional operations
// see also Location

exports.LocationStatus = LocationStatus;

///////////////////////////////////////////////////////////////////////////////////////////////////////
// Decorate other entities
