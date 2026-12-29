const { i18n } = require("../../../../../../core/i18n");
const { OneActionDo } = require("./base/one-action-do");

class OneActionExamine extends OneActionDo {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executeMain() {
    this.doable = true;

    let results = super.executeMain();
    results.feedback = this.doneFeedback();
    results.texts.unshift(this.complement.getStatus().description);
    results.success = true;
    this.mergeFeedbacks(results);

    return results;
  }

  doneFeedback() {
    return i18n.__("you_done_examine", this.nameText(this.cName, this.complementReference));
  }
}

exports.OneActionExamine = OneActionExamine;
