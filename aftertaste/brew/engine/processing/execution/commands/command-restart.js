const { i18n } = require("../../../../../core/i18n");
const { Executor } = require("../base/executor");

class CommandRestart extends Executor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  async execute() {
    await this.terminal.confirm(i18n.__("confirm_restart"), async (services, response) => {
      if (response) {
        await this.terminal.restartStory(services);
      } else {
        await this.terminal.consumeResults(this.buildResults({ feedback: i18n.__("restart_aborted") }));
      }
    });
    // the prompt stays closed until the answer: the first picture takes a while to draw
    return this.buildResults({ success: true, openInput: false });
  }
}

exports.CommandRestart = CommandRestart;
