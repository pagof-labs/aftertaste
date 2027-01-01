const { DataTypes } = require("../../../../adb/adb");
const { ADBComplementEntityDefinition } = require("../abstractions/adb-complement-entity-definition");
const { ADBDeltableEntityDecorator } = require("../abstractions/adb-deltable-entity-decorator");
const { addInitialStatusGetter } = require("../abstractions/adb-inheriting-status-decorator");
const { LocationStatus } = require("./location-status");

class LocationDefinition extends ADBComplementEntityDefinition {
  tableName() {
    return "Location";
  }

  definition() {
    let columns = super.definition();

    columns.name = DataTypes.STRING;
    columns.StatusId = DataTypes.INTEGER;
    columns.protected = DataTypes.BOOLEAN;
    columns.builder_notes = DataTypes.TEXT;

    return columns;
  }

  decorators() {
    let decorators = super.decorators();

    decorators.push(ADBDeltableEntityDecorator);

    return decorators;
  }
}

// Define entity
const Location = new LocationDefinition().createTable();

// Define associations
Location.belongsTo(LocationStatus, { as: "Status" });
LocationStatus.belongsTo(Location);
addInitialStatusGetter(LocationStatus, "LocationId");

// Decorate with additional operations

Location.applyDelta = (name, delta) => {
  let entity = Location.findByName(name);
  if (!entity) {
    console.warn(`Location.applyDelta: Location '${name}' not found`);
    return;
  }
  
  entity.update({ statusTurn: delta.statusTurn });

  const status = LocationStatus.findByLocationAndLabel(entity, delta.statusLabel);
  if (status) {
    entity.setStatus(status);
  }
};

Location.prototype.toDelta = function () {
  let ret = { ...this };
  delete ret.id;
  delete ret.builder_notes;
  delete ret.StatusId;
  ret.className = this.constructor.name;
  let status = this.getStatus();
  ret.statusLabel = status ? status.label : null;
  return ret;
};

exports.Location = Location;

///////////////////////////////////////////////////////////////////////////////////////////////////////
// Decorate other entities

LocationStatus.findByLocationAndLabel = (location, statusLabel) => {
  return LocationStatus.findByWhere({
    LocationId: location.id,
    label: statusLabel,
  });
};

