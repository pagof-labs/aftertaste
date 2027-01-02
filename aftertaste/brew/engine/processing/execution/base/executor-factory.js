const { i18n, ParseLocale } = require("../../../../../core/i18n");
const { AmbiguousTokenExecutor } = require("./ambiguous-token-executor");
const { CommandDispatchExecutor } = require("../commands/base/command-dispatch-executor");
const { DirectionActionDispatchExecutor } = require("../actions/direction/base/direction-action-dispatch-executor");
const { OneActionDispatchExecutor } = require("../actions/one/base/one-action-dispatch-executor");
const {
  OneActionFromDispatchExecutor,
} = require("../actions/one/base/one-action-from-dispatch-executor");
const { TwoActionDispatchExecutor } = require("../actions/two/base/two-action-dispatch-executor");
const { UnknownTokensExecutor } = require("./unknown-tokens-executor");
const { WordType } = require("../../../adb/entities/word");
const { ZeroActionDispatchExecutor } = require("../actions/zero/base/zero-action-dispatch-executor");

class ExecutorFactory {
  executorMap;

  constructor() {
    let asciiMap = [];
    asciiMap.push({
      types: [WordType.command],
      executor: CommandDispatchExecutor,
    });
    asciiMap.push({
      types: [WordType.command, WordType.number],
      executor: CommandDispatchExecutor,
    });
    asciiMap.push({
      types: [WordType.command, WordType.name],
      executor: CommandDispatchExecutor,
    });
    asciiMap.push({
      types: [WordType.command, WordType.name, WordType.number],
      executor: CommandDispatchExecutor,
    });
    asciiMap.push({
      types: [WordType.command, WordType.entity],
      executor: CommandDispatchExecutor,
    });
    asciiMap.push({
      types: [WordType.direction],
      executor: ZeroActionDispatchExecutor,
    });
    asciiMap.push({
      types: [WordType._d_action, WordType.direction],
      executor: DirectionActionDispatchExecutor,
    });
    asciiMap.push({
      types: [WordType._0_action],
      executor: ZeroActionDispatchExecutor,
    });
    asciiMap.push({
      types: [WordType._1_action, WordType.name],
      executor: OneActionDispatchExecutor,
    });
    asciiMap.push({
      types: [WordType._1_action, WordType.name, WordType.preposition, WordType.name],
      executor: OneActionFromDispatchExecutor,
      accepts: (wordMap) => OneActionFromDispatchExecutor.accepts(wordMap),
    });
    asciiMap.push({
      types: [WordType._2_action, WordType.name, WordType.preposition, WordType.name],
      executor: TwoActionDispatchExecutor,
    });

    let japaneseMap = [];
    japaneseMap.push({
      types: [WordType.command],
      executor: CommandDispatchExecutor,
    });
    japaneseMap.push({
      types: [WordType.command, WordType.number],
      executor: CommandDispatchExecutor,
    });
    japaneseMap.push({
      types: [WordType.command, WordType.name],
      executor: CommandDispatchExecutor,
    });
    japaneseMap.push({
      types: [WordType.command, WordType.name, WordType.number],
      executor: CommandDispatchExecutor,
    });
    japaneseMap.push({
      types: [WordType.command, WordType.entity],
      executor: CommandDispatchExecutor,
    });
    japaneseMap.push({
      types: [WordType.direction],
      executor: ZeroActionDispatchExecutor,
    });
    japaneseMap.push({
      types: [WordType._d_action, WordType.particle, WordType.direction],
      executor: DirectionActionDispatchExecutor,
    });
    japaneseMap.push({
      types: [WordType._0_action],
      executor: ZeroActionDispatchExecutor,
    });
    japaneseMap.push({
      types: [WordType._1_action, WordType.particle, WordType.name],
      executor: OneActionDispatchExecutor,
    });
    japaneseMap.push({
      types: [WordType._1_action, WordType.particle, WordType.name, WordType.particle, WordType.name],
      executor: OneActionFromDispatchExecutor,
      accepts: (wordMap) => OneActionFromDispatchExecutor.accepts(wordMap),
    });
    japaneseMap.push({
      types: [WordType._2_action, WordType.particle, WordType.name, WordType.particle, WordType.name],
      executor: TwoActionDispatchExecutor,
    });

    this.executorMap = {
      [ParseLocale.ASCII]: asciiMap,
      [ParseLocale.JAPANESE]: japaneseMap,
    };
  }

  get(terminal, wordMap, toBeConfirmed) {
    this.terminal = terminal;
    if (wordMap.getWords().length > 0) {
      let typeList = wordMap.getWords().map((w) => w.type);
      for (let executorEntry of i18n._p_(this.executorMap)) {
        let entryTypeList = executorEntry.types;
        if (typeList.length != entryTypeList.length) continue;
        let found = true;
        for (let i in typeList) {
          if (typeList[i] != entryTypeList[i]) {
            found = false;
            break;
          }
        }
        if (!found) continue;
        // optional: whether the sentence has a meaning with these words
        if (executorEntry.accepts && !executorEntry.accepts(wordMap)) continue;
        return new executorEntry.executor(terminal, wordMap, toBeConfirmed);
      }
    }
    return null;
  }

  getAmbiguousTokenExecutor(terminal, offendingToken) {
    return new AmbiguousTokenExecutor(terminal, offendingToken);
  }

  getUnknownTokensExecutor(terminal, message) {
    return new UnknownTokensExecutor(terminal, message);
  }
}

module.exports = new ExecutorFactory();
