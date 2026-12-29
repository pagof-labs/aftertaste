const { LocationXLocation } = require("../../../../adb/entities/location-x-location");
const { ExecutionResults } = require("../../base/executor");
const { DirectionActionExecutor } = require("./base/direction-action-executor");

class DirectionActionFly extends DirectionActionExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executeMain() {
    let connections = LocationXLocation.findAllByFromStatus(this.subject.getLocation().getStatus());
    if (connections) {
      const directionCanonicalText = this.direction.getCanonical().text;
      const verbCanonicalText = this.verb.getCanonical().text;
      for (let connection of connections) {
        const connectionVerb = connection.getVerb()?.getCanonical();
        if (
          connection.getDirection().text == directionCanonicalText &&
          (connectionVerb == null || connectionVerb.text == "go" || connectionVerb.text == verbCanonicalText)
        ) {
          this.subject.setLocation(connection.getToLocation());
          return this.buildResults({ success: true, refresh: true, feedback: this.doneFeedback() });
        }
      }
    }
    return this.buildResults({ success: false, refresh: false, feedback: this.cantDoThat() });
  }
}

exports.DirectionActionFly = DirectionActionFly;
