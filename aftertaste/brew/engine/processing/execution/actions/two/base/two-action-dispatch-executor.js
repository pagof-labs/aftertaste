const { DispatchExecutor, ExecutorResolver } = require("../../../base/executor");
const { TwoActionGive } = require("../two-action-give");
const { TwoActionPut } = require("../two-action-put");
const { TwoActionDo } = require("./two-action-do");

class TwoActionResolver extends ExecutorResolver {
  constructor() {
    super();
    this.executors = [TwoActionGive, TwoActionPut];
  }

  resolveExecutor(className) {
    let executor = super.resolveExecutor(className);
    return executor !== null ? executor : TwoActionDo;
  }
}

class TwoActionDispatchExecutor extends DispatchExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.prefix = "TwoAction";
    this.resolver = new TwoActionResolver();
  }
}

exports.TwoActionDispatchExecutor = TwoActionDispatchExecutor;
