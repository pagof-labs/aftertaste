const { Text } = require("./text");
const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");

class TextGroupDefinition extends ADBEntityDefinition {
  tableName() {
    return "TextGroup";
  }

  definition() {
    let columns = super.definition();

    columns.name = DataTypes.STRING;

    return columns;
  }
}

// Define entity
const TextGroup = new TextGroupDefinition().createTable();

// Define associations
TextGroup.hasMany(Text);
Text.belongsTo(TextGroup);

// Decorate with additional operations
// decorateAsEntity(TextGroup);

const getTexts = TextGroup.prototype.getTexts;

/** The texts of the group, in the order given by the author */
TextGroup.prototype.getTexts = function () {
  return getTexts.call(this).sort((a, b) => (a.position || 0) - (b.position || 0));
};

TextGroup.findByName = (value) => {
  return TextGroup.findByField("name", value);
};

exports.TextGroup = TextGroup;
