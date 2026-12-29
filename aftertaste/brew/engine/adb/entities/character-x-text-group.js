const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { ADBDeltableEntityDecorator } = require("../abstractions/adb-deltable-entity-decorator");
const { TextGroup } = require("./text-group");

class CharacterXTextGroupDefinition extends ADBEntityDefinition {
  tableName() {
    return "CharacterXTextGroup";
  }

  definition() {
    let columns = super.definition();

    return columns;
  }

  decorators() {
    let decorators = super.decorators();

    decorators.push(ADBDeltableEntityDecorator);

    return decorators;
  }
}

// Define entity
const CharacterXTextGroup = new CharacterXTextGroupDefinition().createTable();

// Define associations
// see also Character
CharacterXTextGroup.belongsTo(TextGroup);

// Decorate with additional operations
// see also Character

CharacterXTextGroup.findAllByCharacter = (character) => {
  return CharacterXTextGroup.findAllByField("CharacterId", character.id);
};

CharacterXTextGroup.existsByCharacterAndTextGroup = function (character, textGroup) {
  let found = CharacterXTextGroup.findAllByWhere({
    CharacterId: character.id,
    TextGroupId: textGroup.id,
  });
  return found && found.length > 0;
};

CharacterXTextGroup.prototype.toDelta = function () {
  let ret = { ...this };
  delete ret.id;
  delete ret.CharacterId;
  delete ret.TextGroupId;
  ret.className = this.constructor.name;
  const character = this.getCharacter();
  ret.name = character ? character.name : null;
  const textGroup = this.getTextGroup();
  ret.textGroupName = textGroup ? textGroup.name : null;
  return ret;
};

exports.CharacterXTextGroup = CharacterXTextGroup;
