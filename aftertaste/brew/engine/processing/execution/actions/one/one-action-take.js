const { i18n } = require("../../../../../../core/i18n");
const { Variable } = require("../../../../adb/entities/variable");
const { describeMoved, moveFrom, resolveAmount } = require("../amount");
const { OneActionDo } = require("./base/one-action-do");

class OneActionTake extends OneActionDo {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executeMain() {
    if (this.complement instanceof Variable) return this.executeAmount();
    if (!this.complement.takeable) {
      return this.buildResults({ feedback: this.cantDoThat() });
    }

    this.doable = true;

    let results = super.executeMain();
    if (!results.success) return results;
    results.feedback = this.doneFeedback();
    this.mergeFeedbacks(results);

    return results;
  }

  resolveAmount() {
    return resolveAmount(this, { isTaking: true });
  }

  executeAmount() {
    const { amount, sources, results } = this.resolveAmount();
    if (results) return results;
    moveFrom(this.complement, sources, this.subject.InventoryId, amount);
    this.doable = true;
    return this.buildResults({ success: true, feedback: i18n.__("you_take_amount", describeMoved(this.complement, amount)) });
  }

  executeVerb() {
    this.complement.setLocation(this.subject.getInventory());
  }

  doneFeedback() {
    return i18n.__("you_done_take", this.cName.text);
  }

  complementNotInLocation() {
    return this.alreadyDoneFeedback();
  }

  alreadyDoneFeedback() {
    return i18n.__("you_already_own", this.cName.text);
  }

  cantDoThat() {
    if (this.complement === this.subject) return this.thisCantDoThat();
    return i18n.__("you_cant_take", this.cName.text);
  }
}

exports.OneActionTake = OneActionTake;
