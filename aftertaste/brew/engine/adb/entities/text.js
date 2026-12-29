const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");

class TextDefinition extends ADBEntityDefinition {
  tableName() {
    return "Text";
  }

  definition() {
    let columns = super.definition();

    columns.text = DataTypes.TEXT;
    columns.position = DataTypes.INTEGER;

    return columns;
  }
}

// Define entity
const Text = new TextDefinition().createTable();

// Define associations
// see TextGroup

exports.Text = Text;
