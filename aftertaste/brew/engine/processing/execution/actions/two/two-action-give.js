const { Character } = require("../../../../adb/entities/character");
const { Variable } = require("../../../../adb/entities/variable");
const { resolveAmount } = require("../amount");
const { hasReceiveConsequences, receiveAmount } = require("./receive-amount");
const { TwoActionDo } = require("./base/two-action-do");

const PREPOSITIONS = ["to", "に"];

/**
 * "give 5 coins to merchant": moves an amount of a variable to the inventory of a character, only if the author wrote what
 * happens then. With a thing there are only the consequences, as with the verbs of the author
 */
class TwoActionGive extends TwoActionDo {
  canReceive() {
    return (
      this.complement instanceof Variable &&
      this.supplement instanceof Character &&
      PREPOSITIONS.includes(this.preposition.getCanonical().text) &&
      hasReceiveConsequences(this)
    );
  }

  resolveAmount() {
    return this.canReceive() ? resolveAmount(this) : null;
  }

  executeMain() {
    if (!this.canReceive()) return super.executeMain();
    const { amount, sources, results } = this.resolveAmount();
    return results ?? receiveAmount(this, { amount, sources, toId: this.supplement.InventoryId });
  }
}

exports.TwoActionGive = TwoActionGive;
