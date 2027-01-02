const { StepsExecutor } = require("../../base/steps-executor");

/** "take key and lamp": the same command for each name, as only one action */
class ListActionExecutor extends StepsExecutor {
  // those of the commands, in the order of the names
  executors;

  /** @param {DispatchExecutor[]} executors */
  constructor(terminal, executors) {
    super(terminal);
    this.executors = executors;
  }

  async execute() {
    // what the player must choose comes before anything is done: the answer runs all of this again
    for (const executor of this.executors) {
      const results = executor.createExecutor().findQuestion();
      if (results) return results;
    }
    return this.executeSteps(this.executors.map((executor) => () => executor));
  }
}

exports.ListActionExecutor = ListActionExecutor;
