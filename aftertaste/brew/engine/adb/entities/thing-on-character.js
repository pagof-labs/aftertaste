const { CharacterStatus } = require("./character-status");
const { Location } = require("./location");
const { ThingStatus } = require("./thing-status");
const { Word } = require("./word");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBOneActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class ThingOnCharacterDefinition extends ADBEntityDefinition {
  tableName() {
    return "ThingOnCharacter";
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
const ThingOnCharacter = new ThingOnCharacterDefinition().createTable();

// Define associations
ThingOnCharacter.belongsTo(Word, { as: "Action" });
ThingOnCharacter.belongsTo(ThingStatus, { as: "ComplementStatus" });
ThingOnCharacter.belongsTo(CharacterStatus, { as: "BeforeStatus" });
ThingOnCharacter.belongsTo(CharacterStatus, { as: "AfterStatus" });
ThingOnCharacter.belongsTo(Location, { as: "ToLocation" });
ThingOnCharacter.belongsTo(TextGroup, { as: "Transition" });
ThingOnCharacter.belongsTo(TextGroup, { as: "Finale" });

exports.ThingOnCharacter = ThingOnCharacter;
