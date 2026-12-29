const { i18n } = require("../../../../../../../core/i18n");
const { LocationXLocation } = require("../../../../../adb/entities/location-x-location");
const { ExecutionResults } = require("../../../base/executor");
const { ZeroActionExecutor } = require("./zero-action-executor");

class ZeroActionDirection extends ZeroActionExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executeMain() {
    let connections = LocationXLocation.findAllByFromStatus(this.subject.getLocation().getStatus());
    if (connections) {
      const verbCanonicalText = this.verb.getCanonical().text;
      for (let connection of connections) {
        const connectionVerb = connection.getVerb()?.getCanonical();
        if (
          connection.getDirection().text == verbCanonicalText &&
          (connectionVerb == null || connectionVerb.text == "go")
        ) {
          this.subject.setLocation(connection.getToLocation());
          this.doable = true;
          return this.buildResults({ success: true, refresh: true, feedback: this.doneFeedback() });
        }
      }
    }
    return this.buildResults({ feedback: this.cantDoThat() });
  }

  cantDoThat() {
    return i18n.__("you_cant_direction");
  }

  doneFeedback() {
    return i18n.__("you_done_direction", this.verb.getCanonical().text);
  }
}

exports.ZeroActionDirection = ZeroActionDirection;
