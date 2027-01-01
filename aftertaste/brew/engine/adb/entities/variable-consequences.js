const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const {
  ADBOneActionConsequenceEntityDecorator,
  ADBReceiveConsequenceEntityDecorator,
  ADBTimedConsequenceEntityDecorator,
  ADBTwoActionConsequenceEntityDecorator,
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

const STATUSES = { thing: ThingStatus, location: LocationStatus, character: CharacterStatus };

function getDecorator({ isZeroAction, isReceive, isTimed, supplement }) {
  if (isTimed) return ADBTimedConsequenceEntityDecorator;
  if (isReceive) return ADBReceiveConsequenceEntityDecorator;
  if (isZeroAction) return ADBZeroActionConsequenceEntityDecorator;
  return supplement ? ADBTwoActionConsequenceEntityDecorator : ADBOneActionConsequenceEntityDecorator;
}

class VariableConsequenceDefinition extends ADBEntityDefinition {
  constructor(type) {
    super();
    this.type = type;
  }

  tableName() {
    return this.type.entityName;
  }

  definition() {
    let columns = super.definition();

    // how the variable changes: see variableOperations in rule-types.js
    columns.operator = DataTypes.STRING;
    // a number, or the text of a random one
    columns.value = DataTypes.ANY;
    columns.afterText = DataTypes.TEXT;
    columns.negated = DataTypes.BOOLEAN;
    if (this.type.supplement) columns.anySupplementStatus = DataTypes.BOOLEAN;
    if (this.type.isTimed) columns.moment = DataTypes.STRING;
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
  const Entity = new VariableConsequenceDefinition(type).createTable();

  if (!type.isTimed) Entity.belongsTo(Word, { as: "Action" });
  Entity.belongsTo(STATUSES[type.owner], { as: type.ownerColumn.replace(/Id$/, "") });
  if (type.supplement) {
    Entity.belongsTo(Word, { as: "Preposition" });
    Entity.belongsTo(STATUSES[type.supplement], { as: "SupplementStatus" });
  }
  if (type.isReceive) Entity.belongsTo(Variable, { as: "GivenVariable" });
  Entity.belongsTo(Variable, { as: "Variable" });
  // where the amount changes: see amounts.js. Null is the value, which is what the main character carries
  Entity.belongsTo(Location, { as: "Location" });
  Entity.belongsTo(TextGroup, { as: "Transition" });
  Entity.belongsTo(TextGroup, { as: "Finale" });

  return Entity;
}

/** The entities of the consequences which change a variable, by name, e.g. ThingOnVariable or ZeroLocationOnVariable */
exports.variableConsequences = Object.freeze(
  Object.fromEntries(
    consequenceTypes.filter(({ target }) => target === "variable").map((type) => [type.entityName, createEntity(type)]),
  ),
);
