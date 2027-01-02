const terminalStyles = require("../../../../ui/terminal/terminal-styles");
const { Word } = require("../../../adb/entities/word");
const { mainLog, LogLevel } = require("../../../utils/log");
const { ucFirst } = require("../../../utils/utils");

class ExecutionResults {
  success;
  refresh;
  feedback;
  transition;
  finale;
  style;
  openInput;
  texts;
  // the results of each part of a command such as "take all", to be printed instead of these ones
  steps = null;
  // if the command took a turn, what was active before it: see takeSnapshot in time.js
  snapshot = null;
  // what happened by itself after the command: see passTurn in time.js. It is printed after the answer
  events = null;
  // what the player must choose before the command is done: see askWhichOne in names.js
  question = null;
  // the feedback has words which the player may not know: reading them there does not make them known
  hasUnknownWords = false;

  constructor(success, refresh, feedback, transition, finale, style, openInput) {
    this.success = success;
    this.refresh = refresh;
    this.feedback = feedback;
    this.transition = transition;
    this.finale = finale;
    this.style = style;
    this.openInput = openInput;
    this.texts = [];
  }

  static from(data) {
    return new ExecutionResults(
      data.success !== undefined ? data.success : null,
      data.refresh !== undefined ? data.refresh : null,
      data.feedback !== undefined ? data.feedback : null,
      data.transition !== undefined ? data.transition : null,
      data.finale !== undefined ? data.finale : null,
      data.style !== undefined ? data.style : data.success ? null : terminalStyles.ERROR,
      data.openInput !== undefined ? data.openInput : true
    );
  }
}

class ExecutorResolver {
  executors = [];

  resolveExecutor(className) {
    let filteredExecutors = this.executors.filter((clazz) => clazz.name == className);
    return filteredExecutors.length > 0 ? filteredExecutors[0] : null;
  }
}

class Executor {
  terminal;
  wordMap;
  toBeConfirmed;
  // false if it only tells that the input was not understood: then the player can still answer the last question
  isUnderstood = true;
  // the canonical name of a command such as "save", which takes no turn, or null for the actions
  builtInName = null;

  constructor(terminal, wordMap, toBeConfirmed) {
    this.terminal = terminal;
    if (wordMap != undefined) {
      this.wordMap = wordMap;
    }
    if (toBeConfirmed != undefined) {
      this.toBeConfirmed = toBeConfirmed;
    }
  }

  async executePreamble() {
    mainLog(LogLevel.ERROR, `Must override ${this.constructor.name}.executePreamble()`);
  }

  async executeMain() {
    mainLog(LogLevel.ERROR, `Must override ${this.constructor.name}.executeMain()`);
  }

  async execute() {
    try {
      await this.executePreamble();
    } catch (results) {
      if (results) {
        return results;
      }
    }
    return await this.executeMain();
  }

  getWords() {
    return this.wordMap.getWords();
  }

  isToBeConfirmed() {
    return this.toBeConfirmed;
  }

  /**
   * Factory method for ExecutionResults instances. Expects a data object with relevant parameters.
   * @param {*} data { success, refresh, feedback, transition, finale, style }
   * @returns ExecutionResults
   */
  buildResults(data) {
    let results = null;
    if (!(data instanceof ExecutionResults)) {
      results = ExecutionResults.from(data);
    } else {
      results = data;
    }
    this.mergeFeedbacks(results);
    return results;
  }

  mergeFeedbacks(results) {
    if (this.doable && this.possibilityFeedback && this.possibilityFeedback.length > 0)
      results.texts.push(this.possibilityFeedback);
    if (results.success && this.additionalFeedback && this.additionalFeedback.length > 0)
      results.texts.push(this.additionalFeedback);
  }
}

class DispatchExecutor extends Executor {
  prefix;
  resolver;

  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  async execute() {
    return (await this.createExecutor()?.execute()) ?? null;
  }

  /** The executor of the verb, or null if it has none */
  createExecutor() {
    let commandWord = Word.findByText(this.wordMap.getVerb().text);

    const className = this.prefix + ucFirst(commandWord.getCanonical().text);
    const executorClass = this.resolver.resolveExecutor(className);
    return executorClass ? new executorClass(this.terminal, this.wordMap, this.toBeConfirmed) : null;
  }
}

exports.DispatchExecutor = DispatchExecutor;
exports.ExecutionResults = ExecutionResults;
exports.ExecutorResolver = ExecutorResolver;
exports.Executor = Executor;
