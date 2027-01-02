const { i18n } = require("../../../../../../core/i18n");
const { Variable } = require("../../../../adb/entities/variable");
const { describeMoved, moveFrom, resolveAmount } = require("../amount");
const { OneActionDo } = require("./base/one-action-do");

class OneActionDrop extends OneActionDo {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executeMain() {
    if (this.complement instanceof Variable) return this.executeAmount();
    if (!this.complement.droppable) {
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
    return resolveAmount(this);
  }

  executeAmount() {
    const { amount, sources, results } = this.resolveAmount();
    if (results) return results;
    moveFrom(this.complement, sources, this.subject.LocationId, amount);
    this.doable = true;
    return this.buildResults({ success: true, feedback: i18n.__("you_drop_amount", describeMoved(this.complement, amount)) });
  }

  executeVerb() {
    this.complement.setLocation(this.subject.getLocation());
  }

  noSuchComplement() {
    if (this.complement == null) {
      return i18n.__("not_in_inventory");
    }
    return i18n.__("you_do_not_own", this.cName.getCanonical().text);
  }

  doneFeedback() {
    return i18n.__("you_done_drop", this.cName.text);
  }

  cantDoThat() {
    return i18n.__("you_cant_drop", this.cName.text);
  }
}

exports.OneActionDrop = OneActionDrop;
