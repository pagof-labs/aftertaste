const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { findAllEffective } = require("../abstractions/adb-inheriting-status-decorator");
const { Location } = require("./location");
const { LocationStatus } = require("./location-status");
const { Word } = require("./word");

class LocationXLocationDefinition extends ADBEntityDefinition {
  tableName() {
    return "LocationXLocation";
  }

  definition() {
    let columns = super.definition();

    // there is no exit, also if the initial status has one
    columns.negated = DataTypes.BOOLEAN;
    // what the player reads instead of the message of the engine, without an exit or without the verb which it requires
    columns.feedback = DataTypes.TEXT;

    return columns;
  }
}

// Define entity
const LocationXLocation = new LocationXLocationDefinition().createTable();

// Define associations
LocationXLocation.belongsTo(LocationStatus, { as: "FromStatus" });
LocationXLocation.belongsTo(Location, { as: "ToLocation" });
LocationXLocation.belongsTo(Word, { as: "Direction" });
LocationXLocation.belongsTo(Word, { as: "Verb" });

// Decorate with additional operations

/** Those which exist in a status, also the inherited ones */
LocationXLocation.findAllByFromStatus = (status) => {
  return findAllEffective(LocationXLocation, "FromStatusId", "DirectionId", status);
};

/**
 * What the author wrote for who cannot go in a direction, or null. Also a negated row has it
 * @param {Object} status
 * @param {Object} direction - The word
 */
LocationXLocation.findFeedback = (status, direction) => {
  const canonicalId = direction.getCanonical().id;
  const findRow = (from) =>
    from &&
    LocationXLocation.findAllByField("FromStatusId", from.id).find(
      (row) => row.getDirection()?.getCanonical()?.id === canonicalId,
    );
  const row = findRow(status) ?? findRow(status?.getInitialStatus());
  return row?.feedback || null;
};

exports.LocationXLocation = LocationXLocation;
