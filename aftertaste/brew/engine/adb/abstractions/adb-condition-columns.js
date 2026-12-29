const { DataTypes } = require("../../../../adb/adb");

/** The columns of the consequences for the conditions: see rule-types.js */
exports.addConditionColumns = (columns) => {
  // a list, or null
  columns.conditions = DataTypes.ANY;
  // the answer if the conditions are false
  columns.otherwiseText = DataTypes.TEXT;
};
