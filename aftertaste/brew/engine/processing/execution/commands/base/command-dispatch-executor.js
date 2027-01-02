const { DispatchExecutor, ExecutorResolver } = require("../../base/executor");
const { Word } = require("../../../../adb/entities/word");
const { CommandDump } = require("../command-dump");
const { CommandInventory } = require("../command-inventory");
const { CommandLoad } = require("../command-load");
const { CommandLook } = require("../command-look");
const { CommandMemory } = require("../command-memory");
const { CommandQuit } = require("../command-quit");
const { CommandRestart } = require("../command-restart");
const { CommandSave } = require("../command-save");
const { CommandScore } = require("../command-score");
const { CommandStats } = require("../command-stats");

class CommandResolver extends ExecutorResolver {
  constructor() {
    super();
    this.executors = [
      CommandDump,
      CommandInventory,
      CommandLoad,
      CommandLook,
      CommandMemory,
      CommandQuit,
      CommandRestart,
      CommandSave,
      CommandScore,
      CommandStats,
    ];
  }
}

class CommandDispatchExecutor extends DispatchExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.prefix = "Command";
    this.builtInName = Word.findByText(wordMap.getVerb().text).getCanonical().text;
    this.resolver = new CommandResolver();
  }
}

exports.CommandDispatchExecutor = CommandDispatchExecutor;
