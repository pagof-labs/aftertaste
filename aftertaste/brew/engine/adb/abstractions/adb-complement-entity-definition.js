const { ADBFolderableEntityDefinition } = require("./adb-folderable-entity-definition");
const { DataTypes } = require("../../../../adb/adb");
const { normalizeName } = require("../../utils/entity-names");

class ADBComplementEntityDecorator {
  static decorate(EntityClass, table, definition) {
    EntityClass.findByName = (value) => {
      return EntityClass.findByField("name", value == null ? null : normalizeName(value));
    };

    EntityClass._create = EntityClass.create;

    EntityClass.create = (data) => {
      return EntityClass._create({ ...data, name: data.name == null ? null : normalizeName(data.name) });
    };

    /** The text which the game uses for an entity: the canonical word of its name. Null if the player cannot name it */
    EntityClass.getCanonicalName = (entity) => {
      // here because the words are an entity too
      const { Word } = require("../entities/word");
      if (!entity?.name) return null;
      return Word.findNameWord(entity.name, table.toLowerCase())?.getCanonical()?.text ?? null;
    };
  }
}

class ADBComplementEntityDefinition extends ADBFolderableEntityDefinition {
  definition() {
    let columns = super.definition();

    columns.name = DataTypes.STRING;
    // only in a game: the turn in which its current status has begun, if it is not the one at the start
    columns.statusTurn = DataTypes.INTEGER;

    return columns;
  }

  decorators() {
    let decorators = super.decorators();

    decorators.push(ADBComplementEntityDecorator);

    return decorators;
  }
}

exports.ADBComplementEntityDefinition = ADBComplementEntityDefinition;
