const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const {
  ADBReceiveConsequenceEntityDecorator,
  ADBTimedConsequenceEntityDecorator,
  ADBZeroActionConsequenceEntityDecorator,
} = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");
const { consequenceTypes } = require("../consequence-types");
const { CharacterStatus } = require("./character-status");
const { Location } = require("./location");
const { LocationStatus } = require("./location-status");
const { TextGroup } = require("./text-group");
const { ThingStatus } = require("./thing-status");
const { Variable } = require("./variable");
const { Word } = require("./word");

function getDecorator({ isReceive, isTimed }) {
  if (isTimed) return ADBTimedConsequenceEntityDecorator;
  return isReceive ? ADBReceiveConsequenceEntityDecorator : ADBZeroActionConsequenceEntityDecorator;
}

const STATUSES = { thing: ThingStatus, location: LocationStatus, character: CharacterStatus };

class ZeroActionConsequenceDefinition extends ADBEntityDefinition {
  constructor(type) {
    super();
    this.type = type;
  }

  tableName() {
    return this.type.entityName;
  }

  definition() {
    let columns = super.definition();

    if (this.type.target !== "location") columns.afterVisibility = DataTypes.BOOLEAN;
    columns.afterText = DataTypes.TEXT;
    columns.negated = DataTypes.BOOLEAN;
    columns.anyStatus = DataTypes.BOOLEAN;
    if (this.type.isTimed) columns.moment = DataTypes.STRING;
    // for a character which moves to where the main character is, while afterText is for when it leaves
    if (this.type.isTimed && this.type.target === "character") {
      columns.arrivalText = DataTypes.TEXT;
      // instead of ToLocation, for who chooses by itself where to go: see movement.js
      columns.movement = DataTypes.STRING;
      columns.within = DataTypes.ANY;
    }
    addConditionColumns(columns);

    return columns;
  }

  decorators() {
    let decorators = super.decorators();

    decorators.push(getDecorator(this.type));

    return decorators;
  }
}

function createEntity(type) {
  const Entity = new ZeroActionConsequenceDefinition(type).createTable();

  if (!type.isTimed) Entity.belongsTo(Word, { as: "Action" });
  Entity.belongsTo(STATUSES[type.owner], { as: "Status" });
  if (type.isReceive) Entity.belongsTo(Variable, { as: "GivenVariable" });
  Entity.belongsTo(STATUSES[type.target], { as: "BeforeStatus" });
  Entity.belongsTo(STATUSES[type.target], { as: "AfterStatus" });
  if (type.target !== "location") Entity.belongsTo(Location, { as: "ToLocation" });
  Entity.belongsTo(TextGroup, { as: "Transition" });
  Entity.belongsTo(TextGroup, { as: "Finale" });

  return Entity;
}

const createEntities = (isIncluded) =>
  Object.freeze(
    Object.fromEntries(
      consequenceTypes
        .filter((type) => isIncluded(type) && type.target !== "variable")
        .map((type) => [type.entityName, createEntity(type)]),
    ),
  );

/** The entities of the consequences of the verbs used alone, by name, e.g. ZeroLocationOnCharacter. Those which change a
 * variable are in variable-consequences.js */
exports.zeroActionConsequences = createEntities(({ isZeroAction }) => isZeroAction);

/** The same for what happens when an amount of a variable is received, e.g. ReceiveCharacterOnThing */
exports.receiveConsequences = createEntities(({ isReceive }) => isReceive);

/** The same for what happens without a command, e.g. TimeThingOnThing */
exports.timedConsequences = createEntities(({ isTimed }) => isTimed);
