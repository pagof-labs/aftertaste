const { Location } = require("./location");
const { Word } = require("./word");
const { ThingStatus } = require("./thing-status");
const { CharacterStatus } = require("./character-status");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBTwoActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class CharacterCharacterOnThingDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterCharacterOnThing";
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
const CharacterCharacterOnThing = new CharacterCharacterOnThingDefinition().createTable();

// Define associations
CharacterCharacterOnThing.belongsTo(Word, { as: "Action" });
CharacterCharacterOnThing.belongsTo(CharacterStatus, { as: "ComplementStatus" });
CharacterCharacterOnThing.belongsTo(Word, { as: "Preposition" });
CharacterCharacterOnThing.belongsTo(CharacterStatus, { as: "SupplementStatus" });
CharacterCharacterOnThing.belongsTo(ThingStatus, { as: "BeforeStatus" });
CharacterCharacterOnThing.belongsTo(ThingStatus, { as: "AfterStatus" });
CharacterCharacterOnThing.belongsTo(Location, { as: "ToLocation" });
CharacterCharacterOnThing.belongsTo(TextGroup, { as: "Transition" });
CharacterCharacterOnThing.belongsTo(TextGroup, { as: "Finale" });

exports.CharacterCharacterOnThing = CharacterCharacterOnThing;
