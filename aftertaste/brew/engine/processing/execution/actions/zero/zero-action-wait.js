const { i18n } = require("../../../../../../core/i18n");
const { ZeroActionDo } = require("./base/zero-action-do");

/** Lets a turn pass. It can always be done, unless a possibility or the conditions of its consequences stop it */
class ZeroActionWait extends ZeroActionDo {
  executeMain() {
    this.doable = true;
    return super.executeMain();
  }

  doneFeedback() {
    return i18n.__("time_passes");
  }
}

exports.ZeroActionWait = ZeroActionWait;
