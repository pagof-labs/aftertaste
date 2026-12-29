const { i18n } = require("../../../../../../core/i18n");
const { OneActionDo } = require("./base/one-action-do");

class OneActionOpen extends OneActionDo {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  alreadyDoneFeedback() {
    return i18n.__(this.complement.plural ? "already_open_p" : "already_open_s", this.cName.text);
  }

  doneFeedback() {
    return i18n.__("you_done_open", this.nameText(this.cName, this.complementReference));
  }
}

exports.OneActionOpen = OneActionOpen;
