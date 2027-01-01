const { Location } = require("./location");
const { Word } = require("./word");
const { ThingStatus } = require("./thing-status");
const { CharacterStatus } = require("./character-status");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBTwoActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class ThingCharacterOnThingDefinition extends ADBEntityDefinition {
  tableName() {
    return "ThingCharacterOnThing";
  }

  definition() {
    let columns = super.definition();

    columns.afterVisibility = DataTypes.BOOLEAN;
    columns.afterText = DataTypes.TEXT;
    columns.negated = DataTypes.BOOLEAN;
    columns.anyStatus = DataTypes.BOOLEAN;
    columns.anySupplementStatus = DataTypes.BOOLEAN;
    addConditionColumns(columns);

    return columns;
  }

  decorators() {
    let decorators = super.decorators();

    decorators.push(ADBTwoActionConsequenceEntityDecorator);

    return decorators;
  }
}

// Define entity
const ThingCharacterOnThing = new ThingCharacterOnThingDefinition().createTable();

// Define associations
ThingCharacterOnThing.belongsTo(Word, { as: "Action" });
ThingCharacterOnThing.belongsTo(ThingStatus, { as: "ComplementStatus" });
ThingCharacterOnThing.belongsTo(Word, { as: "Preposition" });
ThingCharacterOnThing.belongsTo(CharacterStatus, { as: "SupplementStatus" });
ThingCharacterOnThing.belongsTo(ThingStatus, { as: "BeforeStatus" });
ThingCharacterOnThing.belongsTo(ThingStatus, { as: "AfterStatus" });
ThingCharacterOnThing.belongsTo(Location, { as: "ToLocation" });
ThingCharacterOnThing.belongsTo(TextGroup, { as: "Transition" });
ThingCharacterOnThing.belongsTo(TextGroup, { as: "Finale" });

exports.ThingCharacterOnThing = ThingCharacterOnThing;
