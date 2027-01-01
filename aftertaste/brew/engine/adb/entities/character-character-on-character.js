const { Location } = require("./location");
const { Word } = require("./word");
const { CharacterStatus } = require("./character-status");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBTwoActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class CharacterCharacterOnCharacterDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterCharacterOnCharacter";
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
const CharacterCharacterOnCharacter = new CharacterCharacterOnCharacterDefinition().createTable();

// Define associations
CharacterCharacterOnCharacter.belongsTo(Word, { as: "Action" });
CharacterCharacterOnCharacter.belongsTo(CharacterStatus, { as: "ComplementStatus" });
CharacterCharacterOnCharacter.belongsTo(Word, { as: "Preposition" });
CharacterCharacterOnCharacter.belongsTo(CharacterStatus, { as: "SupplementStatus" });
CharacterCharacterOnCharacter.belongsTo(CharacterStatus, { as: "BeforeStatus" });
CharacterCharacterOnCharacter.belongsTo(CharacterStatus, { as: "AfterStatus" });
CharacterCharacterOnCharacter.belongsTo(Location, { as: "ToLocation" });
CharacterCharacterOnCharacter.belongsTo(TextGroup, { as: "Transition" });
CharacterCharacterOnCharacter.belongsTo(TextGroup, { as: "Finale" });

exports.CharacterCharacterOnCharacter = CharacterCharacterOnCharacter;
