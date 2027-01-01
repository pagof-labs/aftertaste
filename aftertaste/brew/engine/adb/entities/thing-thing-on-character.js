const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { CharacterStatus } = require("./character-status");
const { Location } = require("./location");
const { TextGroup } = require("./text-group");
const { ThingStatus } = require("./thing-status");
const { Word } = require("./word");
const { ADBTwoActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class ThingThingOnCharacterDefinition extends ADBEntityDefinition {
  tableName() {
    return "ThingThingOnCharacter";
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
const ThingThingOnCharacter = new ThingThingOnCharacterDefinition().createTable();

// Define associations
ThingThingOnCharacter.belongsTo(Word, { as: "Action" });
ThingThingOnCharacter.belongsTo(ThingStatus, { as: "ComplementStatus" });
ThingThingOnCharacter.belongsTo(Word, { as: "Preposition" });
ThingThingOnCharacter.belongsTo(ThingStatus, { as: "SupplementStatus" });
ThingThingOnCharacter.belongsTo(CharacterStatus, { as: "BeforeStatus" });
ThingThingOnCharacter.belongsTo(CharacterStatus, { as: "AfterStatus" });
ThingThingOnCharacter.belongsTo(Location, { as: "ToLocation" });
ThingThingOnCharacter.belongsTo(TextGroup, { as: "Transition" });
ThingThingOnCharacter.belongsTo(TextGroup, { as: "Finale" });

exports.ThingThingOnCharacter = ThingThingOnCharacter;
