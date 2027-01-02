const { DataTypes } = require("../../../../adb/adb");
const { i18n } = require("../../../../core/i18n");
const { Location } = require("./location");
const { ADBComplementEntityDefinition } = require("../abstractions/adb-complement-entity-definition");
const { ADBDeltableEntityDecorator } = require("../abstractions/adb-deltable-entity-decorator");
const { addInitialStatusGetter, findAllEffective } = require("../abstractions/adb-inheriting-status-decorator");
const { ThingStatus } = require("./thing-status");
const { ThingStatusPossibility } = require("./thing-status-possibility");
const { describeAmountsIn } = require("../amounts");
const { getAccess, ACCESS } = require("../containers");
const { addArticle } = require("../../utils/articles");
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
    columns.article = DataTypes.STRING; // null if it is automatic: see articles.js
    columns.noArticle = DataTypes.BOOLEAN;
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
    statusTurn: delta.statusTurn,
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

/** What the player can do with the contents, in the current status: see containers.js. Null if it is not a container */
Thing.prototype.getContentsAccess = function () {
  const status = this.getStatus();
  return getAccess(this, status, status?.getInitialStatus());
};

/** The visible things directly inside a container, or none if its contents are hidden */
Thing.prototype.findVisibleContents = function () {
  if (!this.showsContents()) return [];
  return Thing.findAllByWhere({ LocationId: this.ContentsId, visible: true });
};

/**
 * What a character carries: the things in its inventory and those in their containers, at any depth, also if they are not
 * visible. The contents come before their containers, because the last possibility wins: the one closest to the character
 */
Thing.findAllCarried = (inventoryLocation) => {
  const findInside = (locationId) => {
    const things = Thing.findAllByWhere({ LocationId: locationId });
    return [...things.filter(({ ContentsId }) => ContentsId).flatMap(({ ContentsId }) => findInside(ContentsId)), ...things];
  };
  return findInside(inventoryLocation.id);
};

/** Whether the player can see what is inside */
Thing.prototype.showsContents = function () {
  const access = this.getContentsAccess();
  return Boolean(access) && access !== ACCESS.hidden;
};

/** "a lamp, a key, 5 gold coins": some things, and then the amounts of the variables */
Thing.describeList = (things, amounts = []) =>
  [...things.map((thing) => thing.getListCanonical()), ...amounts].join(i18n.__("_comma") + i18n.__("_space"));

/**
 * The lines about the visible contents of some things, and of the containers inside them: "In the chest: a lamp."
 * @param {Thing[]} things
 * @param {boolean} [withEmpty] - Whether to say that one of these is empty, if the player can see it
 * @returns {string[]}
 */
Thing.describeContents = (things, withEmpty = false) =>
  things.flatMap((thing) => {
    const contents = thing.findVisibleContents();
    const amounts = thing.showsContents() ? describeAmountsIn(thing.ContentsId) : [];
    const name = Thing.getCanonicalName(thing) ?? thing.name;
    if (contents.length > 0 || amounts.length > 0) {
      const line = i18n.__(`contents_${thing.container}`, name, Thing.describeList(contents, amounts)) + i18n.__("_fullstop");
      return [line, ...Thing.describeContents(contents)];
    }
    return withEmpty && thing.showsContents() ? [i18n.__(`contents_${thing.container}_empty`, name)] : [];
  });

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
  return addArticle(this, Thing.getCanonicalName(this) || "", i18n.isJapanese);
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

/** Those of the current statuses, also the inherited ones, of all that is carried */
ThingStatusPossibility.findAllByInventory = (inventoryLocation) => {
  return Thing.findAllCarried(inventoryLocation).flatMap((item) =>
    findAllEffective(ThingStatusPossibility, "StatusId", "ActionId", item.getStatus())
  );
};
