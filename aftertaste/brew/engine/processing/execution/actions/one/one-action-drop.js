const { i18n } = require("../../../../../../core/i18n");
const { OneActionDo } = require("./base/one-action-do");

class OneActionDrop extends OneActionDo {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executeMain() {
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
