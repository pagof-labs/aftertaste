const { i18n } = require("../../../../../core/i18n");
const { Executor } = require("./executor");

/** Only tells why a command cannot be done, with a text of the translations */
class MessageExecutor extends Executor {
  message;
  isUnderstood = false;

  constructor(terminal, ...message) {
    super(terminal);
    this.message = message;
  }

  execute() {
    return this.buildResults({ feedback: i18n.__(...this.message) });
  }
}

exports.MessageExecutor = MessageExecutor;
