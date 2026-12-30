const { i18n } = require("../../../../../core/i18n");
const { Executor } = require("./executor");

/** Asks the object of a verb which was typed without it, in Japanese. The parser completes the command with the answer */
class AskObjectExecutor extends Executor {
  verb;
  source;

  /** @param {Object[]} [source] - The words which say from where, before the object: 箱から */
  constructor(terminal, verb, source = []) {
    super(terminal);
    this.verb = verb;
    this.source = source;
  }

  execute() {
    const results = this.buildResults({ success: true, feedback: i18n.__("which_object") });
    results.question = { verb: this.verb, source: this.source, candidates: [] };
    return results;
  }
}

exports.AskObjectExecutor = AskObjectExecutor;
