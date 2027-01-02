const { injectServices, runPlayerAction } = require("../../../../../core/ui/service-injection");
const { Executor } = require("../base/executor");

/** Saves all that was typed and printed, which the page remembers. It is a special word of input-parser.js, as "help" */
class TranscriptExecutor extends Executor {
  builtInName = "transcript";
  // the player can save it and then answer the last question
  isUnderstood = false;

  async execute() {
    // as CommandSave: the service starts after these results have closed the prompt, and opens it again when it is done
    setTimeout(() => runPlayerAction(() => injectServices((services) => services.saveTranscript())), 0);
    return this.buildResults({ openInput: false });
  }
}

exports.TranscriptExecutor = TranscriptExecutor;
