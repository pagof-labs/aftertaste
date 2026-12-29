const { injectServices, runPlayerAction } = require("../../../../../core/ui/service-injection");
const { Executor } = require("../base/executor");

class CommandLoad extends Executor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  async execute() {
    // no confirmation: the player can cancel the choice of the file. The service starts after these results
    // have closed the prompt, and opens it again when it is done.
    setTimeout(() => runPlayerAction(() => injectServices((services) => services.loadSavedGame())), 0);
    return this.buildResults({ openInput: false });
  }
}

exports.CommandLoad = CommandLoad;
