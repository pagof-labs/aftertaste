const { DispatchExecutor } = require("../../../base/executor");
const { DirectionActionResolver } = require("./direction-action-resolver");

class DirectionActionDispatchExecutor extends DispatchExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.prefix = "DirectionAction";
    this.resolver = new DirectionActionResolver();
  }
}

exports.DirectionActionDispatchExecutor = DirectionActionDispatchExecutor;
