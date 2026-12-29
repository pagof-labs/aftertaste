const { i18n } = require("../../../../../core/i18n");
const { mainLog } = require("../../../utils/log");
const { Executor, ExecutionResults } = require("../base/executor");

class CommandQuit extends Executor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  async execute() {
    await this.terminal.confirm(i18n.__("confirm_quit"), async (services, response) => {
      if (response) {
        await this.terminal.print(i18n.__("quitting"));
        await this.terminal.close();
        services.game.clear();
        await services.game.close();
      } else {
        await this.terminal.consumeResults(this.buildResults({ feedback: i18n.__("quit_aborted") }));
      }
    });
    // the prompt stays closed until the answer
    return this.buildResults({ success: true, openInput: false });
  }
}

exports.CommandQuit = CommandQuit;
