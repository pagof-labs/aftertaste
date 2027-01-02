const { i18n } = require("../../../../../core/i18n");
const { Word } = require("../../../adb/entities/word");
const { Executor } = require("../base/executor");

/** Explains how to play. It is a special word of input-parser.js and not a reserved one, so the older stories have it too */
class HelpExecutor extends Executor {
  builtInName = "help";
  // the player can read it and then answer the last question
  isUnderstood = false;

  execute() {
    const lines = ["help_intro", "help_move", "help_examine", "help_things", "help_verbs", "help_more", "help_look"];
    // the older stories do not have it
    if (Word.findByText("wait")) lines.push("help_wait");
    lines.push("help_again", "help_files", "help_transcript");
    const results = this.buildResults({ success: true, feedback: lines.map((line) => i18n.__(line)).join("\n") });
    // its examples must not make known the things of the story with the same names
    results.hasUnknownWords = true;
    return results;
  }
}

exports.HelpExecutor = HelpExecutor;
