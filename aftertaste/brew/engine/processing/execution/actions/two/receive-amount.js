const { i18n } = require("../../../../../../core/i18n");
const { receiveConsequences } = require("../../../../adb/entities/zero-action-consequences");
const { variableConsequences } = require("../../../../adb/entities/variable-consequences");
const { describeMoved, moveFrom } = require("../amount");
const { applyConsequences, findConsequences, hasConsequences, planConsequences } = require("../consequences");
const { describeRevealed, findHiddenContainers } = require("../one/base/one-action-do");

/** What happens when the supplement of an action receives its complement, a variable */
function findReceiveConsequences({ verb, complement, supplement }) {
  const name = `Receive${supplement.constructor.name}On`;
  const find = (Entity, status) => Entity.findAllByParts(verb.getCanonical(), status, complement);
  return findConsequences(supplement, (status) => ({
    thing: find(receiveConsequences[`${name}Thing`], status),
    location: find(receiveConsequences[`${name}Location`], status),
    character: find(receiveConsequences[`${name}Character`], status),
    variable: find(variableConsequences[`${name}Variable`], status),
  }));
}

/**
 * Moves an amount to the supplement of an action, and then the consequences happen. If their conditions refuse it, nothing moves
 * @param {Object} executor
 * @param {{ amount: number, sources: Object[], toId: number }} options - See amount.js
 * @returns {Object} The results
 */
function receiveAmount(executor, { amount, sources, toId }) {
  const { complement: variable, subject } = executor;
  const plan = planConsequences(findReceiveConsequences(executor), amount);
  if (plan.isRefused) return executor.refusedResults(plan.texts);

  // before the consequences, which can change the values in the text
  const amountText = describeMoved(variable, amount);
  const supplementText = executor.nameText(executor.sName, executor.supplementReference);
  const hidden = findHiddenContainers([executor.supplement]);
  moveFrom(variable, sources, toId, amount);
  const { texts, ...changes } = applyConsequences(plan);

  executor.doable = true;
  const feedback = i18n.__("done_2", executor.verb.text, amountText, executor.preposition.text, supplementText);
  const results = executor.buildResults({ success: true, feedback, ...changes });
  results.texts.push(...texts, ...describeRevealed(subject, hidden, changes.refresh));
  return results;
}

/** Whether the author wrote what happens, also if it cannot happen now */
const hasReceiveConsequences = (executor) => hasConsequences(findReceiveConsequences(executor));

module.exports = { hasReceiveConsequences, receiveAmount };
