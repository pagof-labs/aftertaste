const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { DataTypes } = require("../../../../adb/adb");

class ADBFolderableEntityDefinition extends ADBEntityDefinition {
  definition() {
    let columns = super.definition();

    columns.folder = DataTypes.STRING;

    return columns;
  }
}

exports.ADBFolderableEntityDefinition = ADBFolderableEntityDefinition;
