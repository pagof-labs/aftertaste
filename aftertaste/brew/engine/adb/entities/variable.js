const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");
const { ADBDeltableEntityDecorator } = require("../abstractions/adb-deltable-entity-decorator");
const { Location } = require("./location");
const { Word } = require("./word");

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
    // what the game prints when the consequences of a command increase or decrease the value, such as "You lose {money:change}
    // coins.". Null if it prints nothing. The older stories do not have them
    columns.increaseText = DataTypes.TEXT;
    columns.decreaseText = DataTypes.TEXT;
    // what the player types for it, such as "coins", and for only one, such as "coin". Null if it cannot be taken and dropped.
    // Then inventoryText describes any amount of it, and the optional oneText only one: see amounts.js
    columns.itemName = DataTypes.STRING;
    columns.itemSingular = DataTypes.STRING;
    columns.oneText = DataTypes.TEXT;
    // how many there are in the locations, by id, besides the value. Replace it, never change it
    columns.amounts = DataTypes.ANY;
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

Variable.applyDelta = (name, { value, amounts }) => {
  const variable = Variable.findByName(name);
  if (!variable) {
    console.warn(`Variable.applyDelta: Variable '${name}' not found`);
    return;
  }
  if (Number.isSafeInteger(value)) variable.update({ value });
  // the older saved games have none
  if (!amounts) return;
  const byId = Object.entries(amounts).map(([locationName, amount]) => [Location.findByName(locationName)?.id, amount]);
  variable.update({ amounts: Object.fromEntries(byId.filter(([id, amount]) => id && Number.isSafeInteger(amount))) });
};

Variable.prototype.toDelta = function () {
  const delta = { className: this.constructor.name, name: this.name, value: this.value };
  if (!this.itemName) return delta;
  const byName = Object.entries(this.amounts ?? {}).map(([id, amount]) => [Location.findById(Number(id))?.name, amount]);
  return { ...delta, amounts: Object.fromEntries(byName.filter(([name]) => name)) };
};

Variable.findByName = (name) => Variable.findByField("name", name);

/** As for the things: the text which the game uses for what the player can take, or null */
Variable.getCanonicalName = ({ itemName }) =>
  itemName ? (Word.findNameWord(itemName, "variable")?.getCanonical()?.text ?? null) : null;

exports.Variable = Variable;
