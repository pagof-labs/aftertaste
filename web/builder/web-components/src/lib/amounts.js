// The amounts of the variables which the player can take, for the lists of what is in a location. See amounts.js in the engine,
// which the page cannot use because it reads the entities

/**
 * What a location contains, also a hidden one: an inventory or the contents of a thing
 * @param {number|null} locationId
 * @param {{ variables?: Object[], characters?: Object[], story?: Object|null }} rows
 * @returns {{ variable: Object, label: string }[]} In alphabetical order. The label is e.g. "5 coins"
 */
export function getAmountsIn(locationId, { variables, characters, story }) {
  if (!locationId) return [];
  // what the main character carries is the value
  const owner = characters?.find(({ InventoryId }) => InventoryId === locationId);
  const isMain = Boolean(owner) && owner.name === story?.mainCharacterName;
  return (variables ?? [])
    .filter(({ itemName }) => itemName)
    .toSorted((a, b) => a.itemName.localeCompare(b.itemName))
    .map((variable) => ({ variable, amount: isMain ? variable.value : (variable.amounts?.[locationId] ?? 0) }))
    .filter(({ amount }) => typeof amount === "string" || amount > 0) // a text is a random number, such as "random(1, 6)"
    .map(({ variable, amount }) => ({
      variable,
      label: `${amount} ${(amount === 1 && variable.itemSingular) || variable.itemName}`,
    }));
}
