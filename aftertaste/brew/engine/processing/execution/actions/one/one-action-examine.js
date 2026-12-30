const { i18n } = require("../../../../../../core/i18n");
const { Thing } = require("../../../../adb/entities/thing");
const { OneActionDo } = require("./base/one-action-do");

class OneActionExamine extends OneActionDo {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executeMain() {
    this.doable = true;

    let results = super.executeMain();
    results.feedback = this.doneFeedback();
    const isThing = this.complement instanceof Thing;
    const contents = isThing ? Thing.describeContents([this.complement], true) : [];
    results.texts.unshift(this.complement.getStatus().description, ...contents);
    results.success = true;
    // the conditions of the consequences do not prevent the player from looking
    results.style = null;
    this.mergeFeedbacks(results);

    return results;
  }

  needsReach() {
    return false;
  }

  /** The contents are always described */
  describeRevealed() {
    return [];
  }

  doneFeedback() {
    return i18n.__("you_done_examine", this.nameText(this.cName, this.complementReference));
  }
}

exports.OneActionExamine = OneActionExamine;
