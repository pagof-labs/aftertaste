const { Location } = require("./location");
const { ThingStatus } = require("./thing-status");
const { Word } = require("./word");
const { TextGroup } = require("./text-group");
const { CharacterStatus } = require("./character-status");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBTwoActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class CharacterThingOnCharacterDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterThingOnCharacter";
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
const CharacterThingOnCharacter = new CharacterThingOnCharacterDefinition().createTable();

// Define associations
CharacterThingOnCharacter.belongsTo(Word, { as: "Action" });
CharacterThingOnCharacter.belongsTo(CharacterStatus, { as: "ComplementStatus" });
CharacterThingOnCharacter.belongsTo(Word, { as: "Preposition" });
CharacterThingOnCharacter.belongsTo(ThingStatus, { as: "SupplementStatus" });
CharacterThingOnCharacter.belongsTo(CharacterStatus, { as: "BeforeStatus" });
CharacterThingOnCharacter.belongsTo(CharacterStatus, { as: "AfterStatus" });
CharacterThingOnCharacter.belongsTo(Location, { as: "ToLocation" });
CharacterThingOnCharacter.belongsTo(TextGroup, { as: "Transition" });
CharacterThingOnCharacter.belongsTo(TextGroup, { as: "Finale" });

exports.CharacterThingOnCharacter = CharacterThingOnCharacter;
