const { Location } = require("./location");
const { Word } = require("./word");
const { ThingStatus } = require("./thing-status");
const { CharacterStatus } = require("./character-status");
const { TextGroup } = require("./text-group");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { ADBOneActionConsequenceEntityDecorator } = require("../abstractions/adb-action-consequence-entity-decorators");
const { addConditionColumns } = require("../abstractions/adb-condition-columns");

class CharacterOnThingDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterOnThing";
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
const CharacterOnThing = new CharacterOnThingDefinition().createTable();

// Define associations
CharacterOnThing.belongsTo(Word, { as: "Action" });
CharacterOnThing.belongsTo(CharacterStatus, { as: "ComplementStatus" });
CharacterOnThing.belongsTo(ThingStatus, { as: "BeforeStatus" });
CharacterOnThing.belongsTo(ThingStatus, { as: "AfterStatus" });
CharacterOnThing.belongsTo(Location, { as: "ToLocation" });
CharacterOnThing.belongsTo(TextGroup, { as: "Transition" });
CharacterOnThing.belongsTo(TextGroup, { as: "Finale" });

exports.CharacterOnThing = CharacterOnThing;
