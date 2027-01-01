const { i18n } = require("../../../../../core/i18n");
const { describeAmount, moveAmount } = require("../../../adb/amounts");
const { fillValues } = require("../../../game/story-texts");
const { ALL } = require("../../parsing/names");

const sum = (places) => places.reduce((total, { amount }) => total + amount, 0);

/**
 * From where an amount comes, in groups: if all of it is wanted it comes only from the first one, which is not empty
 * @param {Object[]} places - The `amounts` of a candidate of findCandidates
 */
function groupSources(places, isTaking) {
  // what is in a carried purse is taken out of it only if there is nothing else
  const [near, far] = isTaking
    ? [places.filter(({ isCarried }) => !isCarried), places.filter(({ isCarried }) => isCarried)]
    : [places.filter(({ isInInventory }) => isInInventory), places.filter(({ isInInventory }) => !isInInventory)];
  return [near, far].filter((group) => group.length > 0);
}

/**
 * How many the player means with "5 coins", "coin" or "coins", and from where they come
 * @param {Object} executor - Whose complement is a variable
 * @param {Object} [options]
 * @param {boolean} [options.isTaking] - Then "coins" means all of them. With the other verbs the game asks how many, because
 *   the player could lose all the money by mistake
 * @param {number} [options.exceptId] - The location where they go
 * @returns {{ amount: number, sources: Object[] } | { results: Object }} The results if it cannot be done, or not yet
 */
function resolveAmount(executor, { isTaking = false, exceptId = null } = {}) {
  const { complement: variable, complementPlace } = executor;
  // what the player typed: cName can be another word for the same entity
  const name = executor.wordMap.getComplement();
  const refuse = (feedback) => ({ results: executor.buildResults({ feedback }) });

  // the verbs of the author may not require it: then the amounts can also be those of the location
  const owned = isTaking ? complementPlace.amounts : complementPlace.amounts.filter(({ isCarried }) => isCarried);
  if (owned.length === 0) return refuse(executor.complementNotInInventory());
  const reachable = owned.filter(({ isReachable }) => isReachable);
  if (reachable.length === 0) return refuse(executor.notReachable(executor.cName));
  const places = reachable.filter(
    ({ locationId }) => locationId !== exceptId && (!name.fromId || name.fromId === locationId),
  );
  if (places.length === 0) return refuse(i18n.__("already_there_p", executor.cName.getCanonical().text));

  const groups = groupSources(places, isTaking);
  const isOne = variable.itemSingular && name.text.toLowerCase() === variable.itemSingular.toLowerCase();
  const quantity = name.quantity ?? (isOne ? 1 : isTaking || sum(groups.flat()) === 1 ? ALL : null);
  if (quantity === null) {
    const results = executor.buildResults({ success: true, feedback: i18n.__("how_many") });
    results.question = { name, isAmount: true, candidates: [] };
    return { results };
  }
  if (quantity === ALL) return { amount: sum(groups[0]), sources: groups[0] };
  const sources = isTaking ? groups[0] : groups.flat();
  if (quantity > sum(sources)) {
    return refuse(i18n.__(isTaking ? "not_that_many" : "not_that_many_owned"));
  }
  return { amount: quantity, sources };
}

/** Moves an amount from the first of the sources, and then from the others if it is not enough */
function moveFrom(variable, sources, toId, amount) {
  for (const source of sources) {
    const moved = Math.min(amount, source.amount);
    moveAmount(variable, source.locationId, toId, moved);
    amount -= moved;
  }
}

/** The text of an amount, for the feedback */
const describeMoved = (variable, amount) => fillValues(describeAmount(variable, amount));

module.exports = { resolveAmount, moveFrom, describeMoved };
