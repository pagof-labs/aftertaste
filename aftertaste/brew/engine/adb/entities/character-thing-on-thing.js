const { Location } = require("./location");
const { ThingStatus } = require("./thing-status");
const { Word } = require("./word");
const { CharacterStatus } = require("./character-status");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBTwoActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class CharacterThingOnThingDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterThingOnThing";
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
const CharacterThingOnThing = new CharacterThingOnThingDefinition().createTable();

// Define associations
CharacterThingOnThing.belongsTo(Word, { as: "Action" });
CharacterThingOnThing.belongsTo(CharacterStatus, { as: "ComplementStatus" });
CharacterThingOnThing.belongsTo(Word, { as: "Preposition" });
CharacterThingOnThing.belongsTo(ThingStatus, { as: "SupplementStatus" });
CharacterThingOnThing.belongsTo(ThingStatus, { as: "BeforeStatus" });
CharacterThingOnThing.belongsTo(ThingStatus, { as: "AfterStatus" });
CharacterThingOnThing.belongsTo(Location, { as: "ToLocation" });
CharacterThingOnThing.belongsTo(TextGroup, { as: "Transition" });
CharacterThingOnThing.belongsTo(TextGroup, { as: "Finale" });

exports.CharacterThingOnThing = CharacterThingOnThing;
