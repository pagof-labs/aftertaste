/**
 * The variables which the player can take and drop, such as coins: those with an `itemName`. Each location has an amount of
 * them, also the hidden ones: the inventories of the characters and the contents of the things.
 *
 * What the main character carries is the value of the variable, and the other amounts are in `Variable.amounts`. Only this
 * module knows the difference.
 */
const { fillPlaceholders } = require("../utils/variable-names");
const { Variable } = require("./entities/variable");

/** The location whose amount is the value of the variables. Here because the story requires the entities which use this module */
const getMainInventoryId = () => require("../game/story").getMainCharacter()?.InventoryId;

/** How many there are in a location. Never below 0: who has a debt has nothing to drop */
const getAmount = (variable, locationId) =>
  Math.max(0, locationId === getMainInventoryId() ? variable.value : (variable.amounts?.[locationId] ?? 0));

const withAmount = (amounts, locationId, amount) => {
  const { [locationId]: _, ...others } = amounts ?? {};
  return amount > 0 ? { ...others, [locationId]: amount } : others;
};

/** Changes an amount with a function of the current one. What the main character carries can go below 0, as any value */
function changeAmount(variable, locationId, change) {
  if (locationId === getMainInventoryId()) variable.update({ value: change(variable.value) });
  else variable.update({ amounts: withAmount(variable.amounts, locationId, change(getAmount(variable, locationId))) });
}

function moveAmount(variable, fromId, toId, amount) {
  if (fromId === toId) return;
  changeAmount(variable, fromId, (current) => current - amount);
  changeAmount(variable, toId, (current) => current + amount);
}

/** The variables which have something in a location */
const findAmountsIn = (locationId) =>
  Variable.findAll().filter((variable) => variable.itemName && getAmount(variable, locationId) > 0);

/** "5 gold coins". The other variables and the random numbers in the text are still to be filled: see fillValues */
function describeAmount(variable, amount) {
  const text = (amount === 1 && variable.oneText) || variable.inventoryText || `{${variable.name}} ${variable.itemName}`;
  const { name, words } = variable;
  return fillPlaceholders(text, [{ name, words, value: amount }], { keepRandom: true });
}

/** The same for all that is in a location */
const describeAmountsIn = (locationId) =>
  findAmountsIn(locationId).map((variable) => describeAmount(variable, getAmount(variable, locationId)));

module.exports = { getMainInventoryId, getAmount, changeAmount, moveAmount, findAmountsIn, describeAmount, describeAmountsIn };
