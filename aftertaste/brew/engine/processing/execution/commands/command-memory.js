const story = require("../../../game/story");
const { mainLog } = require("../../../utils/log");
const { Executor, ExecutionResults } = require("../base/executor");
const { Thing } = require("../../../adb/entities/thing");
const { i18n } = require("../../../../../core/i18n");
const { Variable } = require("../../../adb/entities/variable");
const { CharacterXTextGroup } = require("../../../adb/entities/character-x-text-group");

class CommandMemory extends Executor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  async execute() {
    let words = this.wordMap.getWords();
    const nArg = words.length == 2 ? words[1] : null;

    let memories = CharacterXTextGroup.findAllByCharacter(story.getMainCharacter());
    if (nArg != null) {
      const n = parseInt(nArg.text) - 1;
      if (n > memories.length - 1) return this.buildResults({ feedback: i18n.__("memory_not_found", n + 1) });
      let m = memories[n];
      let group = m.getTextGroup();
      let texts = group.getTexts().map((item) => item.text);
      if (texts.length > 0) {
        await this.terminal.success(i18n.__("you_remember", group.name) + i18n.__("_colon") + "\n");
        for (let text of texts) {
          await this.terminal.secondary('\n  "' + Variable.fillValues(text.trim()) + '"');
        }
        await this.terminal.skip(1);
      }
      return this.buildResults({ success: true });
    } else {
      let builder = "";
      builder += i18n.__("you_remember_list") + i18n.__("_colon");
      let sep = i18n.__("_space");
      if (memories.length == 0) {
        builder += "\n   - " + i18n.__("nothing_remembered") + " -";
      } else {
        let i = 1;
        for (let m of memories) {
          builder += sep + i++ + ". " + m.getTextGroup().name;
          sep = i18n.__("_comma") + i18n.__("_space");
        }
        builder + ".";
      }
      return this.buildResults({ success: true, feedback: builder });
    }
  }
}

exports.CommandMemory = CommandMemory;
