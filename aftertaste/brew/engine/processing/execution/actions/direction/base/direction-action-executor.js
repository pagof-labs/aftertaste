const { i18n } = require("../../../../../../../core/i18n");
const { mainLog, LogLevel } = require("../../../../../utils/log");
const { ZeroActionExecutor } = require("../../zero/base/zero-action-executor");

class DirectionActionExecutor extends ZeroActionExecutor {
  direction;

  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.direction = wordMap.getComplement();
  }

  cantDoThat() {
    return i18n.__("you_cant_direction_verb", this.verb.getCanonical().text);
  }

  doneFeedback() {
    return i18n.__("you_done_direction_verb", this.verb.getCanonical().text, this.direction.getCanonical().text);
  }
}

exports.DirectionActionExecutor = DirectionActionExecutor;
