const { ExecutorResolver } = require("../../../base/executor");
const { DirectionActionFly } = require("../direction-action-fly");
const { DirectionActionGo } = require("../direction-action-go");

class DirectionActionResolver extends ExecutorResolver {
  constructor() {
    super();
    this.executors = [DirectionActionFly, DirectionActionGo];
  }
}

exports.DirectionActionResolver = DirectionActionResolver;
