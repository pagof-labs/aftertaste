const { DirectionActionExecutor } = require("./base/direction-action-executor");

class DirectionActionFly extends DirectionActionExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executeMain() {
    return this.move(this.direction, this.verb);
  }
}

exports.DirectionActionFly = DirectionActionFly;
