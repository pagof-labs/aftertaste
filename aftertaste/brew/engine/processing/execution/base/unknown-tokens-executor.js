const { i18n } = require("../../../../../core/i18n");
const { Executor } = require("./executor");

/** Replies to a sentence with unknown words: see unknown-words.js */
class UnknownTokensExecutor extends Executor {
  message;
  isUnderstood = false;

  constructor(terminal, message) {
    super(terminal);
    this.message = message;
  }

  execute() {
    const results = this.buildResults({ feedback: i18n.__(...this.message) });
    // the reply can repeat a name which the player does not know: it must not make it known
    results.hasUnknownWords = true;
    return results;
  }
}

exports.UnknownTokensExecutor = UnknownTokensExecutor;
