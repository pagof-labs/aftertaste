const { DataTypes } = require("../../../../adb/adb");
const { i18n } = require("../../../../core/i18n");
const { Location } = require("./location");
const { ADBComplementEntityDefinition } = require("../abstractions/adb-complement-entity-definition");
const { ADBDeltableEntityDecorator } = require("../abstractions/adb-deltable-entity-decorator");
const { addInitialStatusGetter, findAllEffective } = require("../abstractions/adb-inheriting-status-decorator");
const { ThingStatus } = require("./thing-status");
const { ThingStatusPossibility } = require("./thing-status-possibility");
const { normalizeName } = require("../../utils/entity-names");
const { mainLog } = require("../../utils/log");

class ThingDefinition extends ADBComplementEntityDefinition {
  tableName() {
    return "Thing";
  }

  definition() {
    let columns = super.definition();

    columns.visible = DataTypes.BOOLEAN;
    columns.takeable = DataTypes.BOOLEAN;
    columns.droppable = DataTypes.BOOLEAN;
    columns.plural = DataTypes.BOOLEAN;
    columns.container = DataTypes.STRING; // see containers.js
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
const Thing = new ThingDefinition().createTable();

// Define associations
Thing.belongsTo(Location);
Thing.belongsTo(Location, { as: "Contents" });
Thing.belongsTo(ThingStatus, { as: "Status" });
ThingStatus.belongsTo(Thing);
addInitialStatusGetter(ThingStatus, "ThingId");

// Decorate with additional operations

Thing.applyDelta = (name, delta) => {
  let entity = Thing.findByName(name);
  if (!entity) {
    console.warn(`Thing.applyDelta: Thing '${name}' not found`);
    return;
  }
  
  entity.update({
    visible: delta.visible,
    takeable: delta.takeable,
    droppable: delta.droppable,
  });
  
  const location = Location.findByName(delta.locationName);
  const status = ThingStatus.findByThingAndLabel(entity, delta.statusLabel);
  
  if (location) {
    entity.setLocation(location);
  }
  if (status) {
    entity.setStatus(status);
  }
};

Thing.prototype.toDelta = function () {
  let ret = { ...this };
  delete ret.id;
  delete ret.builder_notes;
  delete ret.StatusId;
  delete ret.LocationId;
  delete ret.ContentsId;
  ret.className = this.constructor.name;
  const status = this.getStatus();
  ret.statusLabel = status ? status.label : null;
  const location = this.getLocation();
  ret.locationName = location ? location.name : null;
  return ret;
};

/** The name of the hidden location with what a container contains */
Thing.contents = (name) => `${normalizeName(name)} contents`;

/** Creates the hidden location of a container if it is missing, and gives it the name and the folder of the thing */
Thing.prototype.setContentsLocation = function () {
  const values = { name: Thing.contents(this.name), folder: this.folder || null, protected: true };
  const location = this.getContents();
  if (location) location.update(values);
  else this.setContents(Location.create(values));
};

Thing.findAllByLocation = (location, visible = null, takeable = null) => {
  const where = {};
  where.LocationId = location.id;
  if (visible != null) where.visible = visible;
  if (takeable != null) where.takeable = takeable;
  return Thing.findAllByWhere(where);
};

Thing.findVisibleByLocationAndCanonical = (location, canonical) => {
  const visibleThings = Thing.findAllByWhere({
    LocationId: location.id,
    visible: true,
  });
  if (visibleThings && visibleThings.length > 0) {
    let withCanonical = visibleThings.filter((item) => {
      const itemCanonical = Thing.getCanonicalName(item);
      return itemCanonical != null && itemCanonical == canonical.text;
    });
    if (withCanonical.length > 0) {
      return withCanonical[0];
    }
  }
  return null;
};

Thing.prototype.getListCanonical = function () {
  const canonical = Thing.getCanonicalName(this);
  return (this.plural ? "" : i18n.__("_single_indeterminate_article")) + (canonical || "");
};

exports.Thing = Thing;

///////////////////////////////////////////////////////////////////////////////////////////////////////
// Decorate other entities

ThingStatus.findByThingAndLabel = (thing, statusLabel) => {
  return ThingStatus.findByWhere({
    ThingId: thing.id,
    label: statusLabel,
  });
};

/** Those of the current statuses, also the inherited ones */
ThingStatusPossibility.findAllByInventory = (inventoryLocation) => {
  const things = Thing.findAllByWhere({
    LocationId: inventoryLocation.id,
  });
  return things.flatMap((item) =>
    findAllEffective(ThingStatusPossibility, "StatusId", "ActionId", item.getStatus())
  );
};
