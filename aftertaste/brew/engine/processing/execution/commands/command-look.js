const { Executor, ExecutionResults } = require("../base/executor");

class CommandLook extends Executor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  async execute() {
    await this.terminal.skip();
    await this.terminal.showLocation();
    return this.buildResults({ success: true });
  }
}

exports.CommandLook = CommandLook;
