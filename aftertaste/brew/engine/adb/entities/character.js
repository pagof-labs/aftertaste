const { CharacterStatus } = require("./character-status");
const { Location } = require("./location");
const { TextGroup } = require("./text-group");
const { CharacterXTextGroup } = require("./character-x-text-group");
const { ADBComplementEntityDefinition } = require("../abstractions/adb-complement-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBDeltableEntityDecorator } = require("../abstractions/adb-deltable-entity-decorator");
const { addInitialStatusGetter } = require("../abstractions/adb-inheriting-status-decorator");
const { mainLog, LogLevel } = require("../../utils/log");
const { normalizeName } = require("../../utils/entity-names");
const { ucFirst } = require("../../utils/utils");

class CharacterDefinition extends ADBComplementEntityDefinition {
  tableName() {
    return "Character";
  }

  definition() {
    let columns = super.definition();

    columns.name = DataTypes.TEXT;
    columns.visible = DataTypes.BOOLEAN;
    columns.StatusId = DataTypes.INTEGER;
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
const Character = new CharacterDefinition().createTable();

// Define associations
Character.belongsTo(Location);
Character.belongsTo(Location, { as: "Inventory" });
Character.belongsTo(CharacterStatus, { as: "Status" });
CharacterStatus.belongsTo(Character);
addInitialStatusGetter(CharacterStatus, "CharacterId");
CharacterXTextGroup.belongsTo(Character);

// Decorate with additional operations

Character.applyDelta = (name, delta) => {
  let entity = Character.findByName(name);
  if (!entity) {
    mainLog(LogLevel.WARNING, `Character.applyDelta: Character '${name}' not found`);
    return;
  }
  
  if (delta.visible !== undefined) {
    entity.update({ visible: delta.visible });
  }
  entity.update({ statusTurn: delta.statusTurn });

  const location = Location.findByName(delta.locationName);
  const status = CharacterStatus.findByCharacterAndLabel(entity, delta.statusLabel);
  
  if (location) {
    entity.setLocation(location);
  }
  if (status) {
    entity.setStatus(status);
  }
};

CharacterXTextGroup.applyDelta = (name, delta) => {
  const character = Character.findByName(name);
  const textGroup = TextGroup.findByName(delta.textGroupName);
  
  // Check if character and textGroup exist before proceeding
  if (!character || !textGroup) {
    mainLog(LogLevel.WARNING, `CharacterXTextGroup.applyDelta: Character '${name}' or TextGroup '${delta.textGroupName}' not found`);
    return;
  }
  
  let entity = CharacterXTextGroup.findByWhere({
    CharacterId: character.id,
    TextGroupId: textGroup.id,
  });
  if (!entity) {
    entity = CharacterXTextGroup.create();
    entity.setCharacter(character);
    entity.setTextGroup(textGroup);
  }
};

Character.prototype.remembers = function (toRemember) {
  return CharacterXTextGroup.existsByCharacterAndTextGroup(this, toRemember);
};

Character.prototype.remember = function (textGroupId) {
  let toBeRemembered = TextGroup.findById(textGroupId);
  if (!this.remembers(toBeRemembered)) {
    let newMemory = CharacterXTextGroup.create();
    newMemory.setCharacter(this);
    newMemory.setTextGroup(toBeRemembered);
  }
};

Character.prototype.toDelta = function () {
  let ret = { ...this };
  delete ret.id;
  delete ret.builder_notes;
  delete ret.StatusId;
  delete ret.LocationId;
  ret.className = this.constructor.name;
  const status = this.getStatus();
  ret.statusLabel = status ? status.label : null;
  const location = this.getLocation();
  ret.locationName = location ? location.name : null;
  return ret;
};

Character.inventory = (name) => {
  return `${normalizeName(name)} inventory`;
};

Character.findVisibleByLocationAndCanonical = (location, canonical) => {
  const visibleCharacters = Character.findAllByWhere({
    LocationId: location.id,
    visible: true,
  });
  if (visibleCharacters && visibleCharacters.length > 0) {
    let withCanonical = visibleCharacters.filter((item) => {
      const itemCanonical = Character.getCanonicalName(item);
      return itemCanonical != null && itemCanonical == canonical.text;
    });
    if (withCanonical.length > 0) {
      return withCanonical[0];
    }
  }
  return null;
};

/** Finds a character wherever it is, visible or not */
Character.findByCanonical = (canonical) => {
  return Character.findAll().find((item) => Character.getCanonicalName(item) === canonical.text) ?? null;
};

/** The value of a text field of the current status. If it is empty, the one of the initial status applies */
Character.prototype._getStatusText = function (field) {
  const initial = CharacterStatus.findByCharacterAndLabel(this, "initial");
  return this.getStatus()?.[field]?.trim() || initial?.[field]?.trim() || null;
};

/** How the character is introduced in a location description: "A guard", or its name */
Character.prototype.getPresence = function () {
  const presence = this._getStatusText("presence");
  return ucFirst(presence ?? this.name);
};

/** The same, only if the author wrote it */
Character.prototype.getWrittenReference = function () {
  return this._getStatusText("reference");
};

/** How the character is called inside the reply to a command: "the guard", or its name */
Character.prototype.getReference = function () {
  return this.getWrittenReference() ?? ucFirst(Character.getCanonicalName(this) ?? this.name);
};

Character.prototype.setInventoryLocation = function () {
  let entity = this.getInventory() ?? Location.findByName(Character.inventory(this.name));
  if (entity == null) {
    entity = Location.create({
      name: Character.inventory(this.name),
      protected: true,
      folder: this.folder || null,
    });
  } else {
    // Ensure existing inventory location is marked as protected
    if (!entity.protected) {
      entity.update({ protected: true });
    }
    // Update folder to match character's folder
    if (entity.folder !== this.folder) {
      entity.update({ folder: this.folder || null });
    }
  }
  this.setInventory(entity);
};

exports.Character = Character;

///////////////////////////////////////////////////////////////////////////////////////////////////////
// Decorate other entities

CharacterStatus.findByCharacterAndLabel = (character, statusLabel) => {
  return CharacterStatus.findByWhere({
    CharacterId: character.id,
    label: statusLabel,
  });
};
