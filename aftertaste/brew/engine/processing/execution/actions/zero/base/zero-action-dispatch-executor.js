const { DispatchExecutor, ExecutorResolver } = require("../../../base/executor");
const {
  ZeroActionDown,
  ZeroActionEast,
  ZeroActionNorth,
  ZeroActionNortheast,
  ZeroActionNorthwest,
  ZeroActionSouth,
  ZeroActionSoutheast,
  ZeroActionSouthwest,
  ZeroActionUp,
  ZeroActionWest,
} = require("../zero-action-directions");
const { ZeroActionWait } = require("../zero-action-wait");
const { ZeroActionDo } = require("./zero-action-do");

class ZeroActionResolver extends ExecutorResolver {
  constructor() {
    super();
    this.executors = [
      ZeroActionDown,
      ZeroActionEast,
      ZeroActionNorth,
      ZeroActionNortheast,
      ZeroActionNorthwest,
      ZeroActionSouth,
      ZeroActionSoutheast,
      ZeroActionSouthwest,
      ZeroActionUp,
      ZeroActionWait,
      ZeroActionWest,
    ];
  }

  resolveExecutor(className) {
    return super.resolveExecutor(className) ?? ZeroActionDo;
  }
}

class ZeroActionDispatchExecutor extends DispatchExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.prefix = "ZeroAction";
    this.resolver = new ZeroActionResolver();
  }
}

exports.ZeroActionDispatchExecutor = ZeroActionDispatchExecutor;
