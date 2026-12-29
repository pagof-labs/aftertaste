const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { fillPlaceholders } = require("../../utils/variable-names");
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

/** A text of the story, with the values of the variables instead of their names: see variable-names.js */
Variable.fillValues = (text) => fillPlaceholders(text, Variable.findAll());

exports.Variable = Variable;
