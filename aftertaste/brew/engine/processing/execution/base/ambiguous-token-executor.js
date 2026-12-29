const { i18n } = require("../../../../../core/i18n");
const { Executor, ExecutionResults } = require("./executor");

class AmbiguousTokenExecutor extends Executor {
  offendingToken;
  isUnderstood = false;

  constructor(terminal, offendingToken) {
    super(terminal);
    this.offendingToken = offendingToken;
  }

  execute() {
    return this.buildResults({ feedback: i18n.__("word_ambiguous", this.offendingToken) });
  }
}

exports.AmbiguousTokenExecutor = AmbiguousTokenExecutor;
