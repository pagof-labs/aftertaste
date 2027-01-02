const { i18n } = require("../../../../../../core/i18n");
const { Thing } = require("../../../../adb/entities/thing");
const { Variable } = require("../../../../adb/entities/variable");
const { describeAmount } = require("../../../../adb/amounts");
const { isDarkHere } = require("../../../../game/darkness");
const { OneActionDo } = require("./base/one-action-do");

class OneActionExamine extends OneActionDo {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  /** In the dark nothing can be examined, also what is carried */
  executePreamble() {
    if (isDarkHere()) throw this.buildResults({ feedback: i18n.__("too_dark") });
    super.executePreamble();
  }

  executeMain() {
    this.doable = true;
    if (this.complement instanceof Variable) {
      const results = this.buildResults({ success: true, feedback: this.doneFeedback() });
      results.texts.unshift(...this.complementPlace.amounts.map(({ amount }) => describeAmount(this.complement, amount)));
      return results;
    }

    let results = super.executeMain();
    results.feedback = this.doneFeedback();
    const isThing = this.complement instanceof Thing;
    const contents = isThing ? Thing.describeContents([this.complement], true) : [];
    const { description } = this.complement.getStatus();
    // the authors often do not describe the main character
    if (this.complement === this.subject && !description?.trim()) results.feedback = i18n.__("nothing_special_about_you");
    else results.texts.unshift(description, ...contents);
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
