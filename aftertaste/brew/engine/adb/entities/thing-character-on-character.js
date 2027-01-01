const { Location } = require("./location");
const { ThingStatus } = require("./thing-status");
const { Word } = require("./word");
const { CharacterStatus } = require("./character-status");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBTwoActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class ThingCharacterOnCharacterDefinition extends ADBEntityDefinition {
  tableName() {
    return "ThingCharacterOnCharacter";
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
const ThingCharacterOnCharacter = new ThingCharacterOnCharacterDefinition().createTable();

// Define associations
ThingCharacterOnCharacter.belongsTo(Word, { as: "Action" });
ThingCharacterOnCharacter.belongsTo(ThingStatus, { as: "ComplementStatus" });
ThingCharacterOnCharacter.belongsTo(Word, { as: "Preposition" });
ThingCharacterOnCharacter.belongsTo(CharacterStatus, { as: "SupplementStatus" });
ThingCharacterOnCharacter.belongsTo(CharacterStatus, { as: "BeforeStatus" });
ThingCharacterOnCharacter.belongsTo(CharacterStatus, { as: "AfterStatus" });
ThingCharacterOnCharacter.belongsTo(Location, { as: "ToLocation" });
ThingCharacterOnCharacter.belongsTo(TextGroup, { as: "Transition" });
ThingCharacterOnCharacter.belongsTo(TextGroup, { as: "Finale" });

exports.ThingCharacterOnCharacter = ThingCharacterOnCharacter;
