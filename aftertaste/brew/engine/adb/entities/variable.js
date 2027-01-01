const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { ADBDeltableEntityDecorator } = require("../abstractions/adb-deltable-entity-decorator");

/** A number of the story, such as money. `value` is the initial one in the story, and the current one in a game */
class VariableDefinition extends ADBEntityDefinition {
  tableName() {
    return "Variable";
  }

  definition() {
    let columns = super.definition();

    columns.name = DataTypes.STRING;
    columns.value = DataTypes.INTEGER;
    // the words for ranges of values: see variable-words.js. The older stories do not have it
    columns.words = DataTypes.ANY;
    // what the command "inventory" lists after the things, such as "{money} gold coins". The older stories do not have it
    columns.inventoryText = DataTypes.TEXT;
    // whether the inventory does not list it when the value is 0
    columns.hiddenIfZero = DataTypes.BOOLEAN;
    columns.builder_notes = DataTypes.TEXT;

    return columns;
  }

  decorators() {
    let decorators = super.decorators();

    decorators.push(ADBDeltableEntityDecorator);

    return decorators;
  }
}

const Variable = new VariableDefinition().createTable();

Variable.applyDelta = (name, { value }) => {
  const variable = Variable.findByName(name);
  if (!variable) {
    console.warn(`Variable.applyDelta: Variable '${name}' not found`);
    return;
  }
  if (Number.isSafeInteger(value)) variable.update({ value });
};

Variable.prototype.toDelta = function () {
  return { className: this.constructor.name, name: this.name, value: this.value };
};

Variable.findByName = (name) => Variable.findByField("name", name);

exports.Variable = Variable;
