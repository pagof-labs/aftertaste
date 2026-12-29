const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { ADBZeroActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");
const { consequenceTypes } = require("../consequence-types");
const { CharacterStatus } = require("./character-status");
const { Location } = require("./location");
const { LocationStatus } = require("./location-status");
const { TextGroup } = require("./text-group");
const { ThingStatus } = require("./thing-status");
const { Word } = require("./word");

const STATUSES = { thing: ThingStatus, location: LocationStatus, character: CharacterStatus };

class ZeroActionConsequenceDefinition extends ADBEntityDefinition {
  constructor({ entityName, target }) {
    super();
    this.entityName = entityName;
    this.target = target;
  }

  tableName() {
    return this.entityName;
  }

  definition() {
    let columns = super.definition();

    if (this.target !== "location") columns.afterVisibility = DataTypes.BOOLEAN;
    columns.afterText = DataTypes.TEXT;
    columns.negated = DataTypes.BOOLEAN;
    columns.anyStatus = DataTypes.BOOLEAN;
    addConditionColumns(columns);

    return columns;
  }

  decorators() {
    let decorators = super.decorators();

    decorators.push(ADBZeroActionConsequenceEntityDecorator);

    return decorators;
  }
}

function createEntity(type) {
  const Entity = new ZeroActionConsequenceDefinition(type).createTable();

  Entity.belongsTo(Word, { as: "Action" });
  Entity.belongsTo(STATUSES[type.owner], { as: "Status" });
  Entity.belongsTo(STATUSES[type.target], { as: "BeforeStatus" });
  Entity.belongsTo(STATUSES[type.target], { as: "AfterStatus" });
  if (type.target !== "location") Entity.belongsTo(Location, { as: "ToLocation" });
  Entity.belongsTo(TextGroup, { as: "Transition" });
  Entity.belongsTo(TextGroup, { as: "Finale" });

  return Entity;
}

/** The entities of the consequences of the verbs used alone, by name, e.g. ZeroLocationOnCharacter. Those which change a
 * variable are in variable-consequences.js */
exports.zeroActionConsequences = Object.freeze(
  Object.fromEntries(
    consequenceTypes
      .filter(({ isZeroAction, target }) => isZeroAction && target !== "variable")
      .map((type) => [type.entityName, createEntity(type)]),
  ),
);
