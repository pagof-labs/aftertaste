const { i18n } = require("../../../../../../../core/i18n");
const { ZeroActionExecutor } = require("./zero-action-executor");

class ZeroActionDirection extends ZeroActionExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executeMain() {
    // the feedback of the possibility is added only if the player moves
    this.doable = true;
    return this.move(this.verb);
  }

  cantDoThat() {
    return i18n.__("you_cant_direction");
  }

  doneFeedback() {
    return i18n.__("you_done_direction", this.verb.getCanonical().text);
  }
}

exports.ZeroActionDirection = ZeroActionDirection;
