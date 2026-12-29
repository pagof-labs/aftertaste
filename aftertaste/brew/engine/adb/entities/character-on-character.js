const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { ADBOneActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");
const { CharacterStatus } = require("./character-status");
const { Location } = require("./location");
const { TextGroup } = require("./text-group");
const { Word } = require("./word");

class CharacterOnCharacterDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterOnCharacter";
  }

  definition() {
    let columns = super.definition();

    columns.afterVisibility = DataTypes.BOOLEAN;
    columns.afterText = DataTypes.TEXT;
    columns.negated = DataTypes.BOOLEAN;
    columns.anyStatus = DataTypes.BOOLEAN;
    addConditionColumns(columns);

    return columns;
  }

  decorators() {
    let decorators = super.decorators();

    decorators.push(ADBOneActionConsequenceEntityDecorator);

    return decorators;
  }
}

// Define entity
const CharacterOnCharacter = new CharacterOnCharacterDefinition().createTable();

// Define associations
CharacterOnCharacter.belongsTo(Word, { as: "Action" });
CharacterOnCharacter.belongsTo(CharacterStatus, { as: "ComplementStatus" });
CharacterOnCharacter.belongsTo(CharacterStatus, { as: "BeforeStatus" });
CharacterOnCharacter.belongsTo(CharacterStatus, { as: "AfterStatus" });
CharacterOnCharacter.belongsTo(Location, { as: "ToLocation" });
CharacterOnCharacter.belongsTo(TextGroup, { as: "Transition" });
CharacterOnCharacter.belongsTo(TextGroup, { as: "Finale" });

exports.CharacterOnCharacter = CharacterOnCharacter;
