const { i18n } = require("../../../../../../core/i18n");
const { OneActionDo } = require("./base/one-action-do");

class OneActionClose extends OneActionDo {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  alreadyDoneFeedback() {
    return i18n.__(this.complement.plural ? "already_closed_p" : "already_closed_s", this.cName.text);
  }

  doneFeedback() {
    return i18n.__("you_done_close", this.nameText(this.cName, this.complementReference));
  }
}

exports.OneActionClose = OneActionClose;
