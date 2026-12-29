const { i18n } = require("../../../../../core/i18n");
const { Executor, ExecutionResults } = require("./executor");

class UnknownTokensExecutor extends Executor {
  offendingTokens;
  isUnderstood = false;

  constructor(terminal, offendingTokens) {
    super(terminal);
    this.offendingTokens = offendingTokens;
  }

  execute() {
    let tokenCommaList = this.offendingTokens.join(", ");
    const results = this.buildResults({ feedback: i18n.__("cant_understand", tokenCommaList) });
    results.hasUnknownWords = true;
    return results;
  }
}

exports.UnknownTokensExecutor = UnknownTokensExecutor;
