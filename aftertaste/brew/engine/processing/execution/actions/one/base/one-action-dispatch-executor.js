const { DispatchExecutor, ExecutorResolver } = require("../../../base/executor");
const { OneActionClose } = require("../one-action-close");
const { OneActionDrop } = require("../one-action-drop");
const { OneActionExamine } = require("../one-action-examine");
const { OneActionOpen } = require("../one-action-open");
const { OneActionTake } = require("../one-action-take");
const { OneActionDo } = require("./one-action-do");

class OneActionResolver extends ExecutorResolver {
  constructor() {
    super();
    this.executors = [OneActionClose, OneActionDrop, OneActionExamine, OneActionOpen, OneActionTake];
  }

  resolveExecutor(className) {
    let executor = super.resolveExecutor(className);
    return executor !== null ? executor : OneActionDo;
  }
}

class OneActionDispatchExecutor extends DispatchExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.prefix = "OneAction";
    this.resolver = new OneActionResolver();
  }
}

exports.OneActionDispatchExecutor = OneActionDispatchExecutor;
