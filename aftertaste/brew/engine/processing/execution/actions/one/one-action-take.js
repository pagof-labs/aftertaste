const { i18n } = require("../../../../../../core/i18n");
const { OneActionDo } = require("./base/one-action-do");

class OneActionTake extends OneActionDo {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executeMain() {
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
    return i18n.__("you_cant_take", this.cName.text);
  }
}

exports.OneActionTake = OneActionTake;
