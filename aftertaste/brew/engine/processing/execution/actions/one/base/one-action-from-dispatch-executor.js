const { DispatchExecutor, ExecutorResolver } = require("../../../base/executor");
const { OneActionFromTake } = require("../one-action-from-take");

const PREPOSITIONS = ["from", "から"];

class OneActionFromResolver extends ExecutorResolver {
  executors = [OneActionFromTake];
}

/** The verbs with one name which can also say where the thing is: "take lamp from chest" */
class OneActionFromDispatchExecutor extends DispatchExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.prefix = "OneActionFrom";
    this.resolver = new OneActionFromResolver();
  }

  /** The other verbs and prepositions are not a sentence: "examine lamp with chest" */
  static accepts(wordMap) {
    return (
      wordMap.getVerb().getCanonical().text === "take" &&
      PREPOSITIONS.includes(wordMap.getPreposition().getCanonical().text)
    );
  }
}

exports.OneActionFromDispatchExecutor = OneActionFromDispatchExecutor;
