const story = require("../../../game/story");
const { Executor } = require("../base/executor");
const { i18n } = require("../../../../../core/i18n");

class CommandStats extends Executor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  async execute() {
    let builder = "";

    const stats = this.terminal.story.stats;
    builder += this.statString("actions_executed", stats.executedActionsNumber) + "\n";
    builder += this.statString("locations_visited", stats.distinctLocationsArray.length) + "\n";
    builder += this.statString("turns_passed", stats.totalPlayTurns) + "\n";

    builder += i18n.__("play_time", this.timeString(Math.round(stats.totalPlayTime)));

    return this.buildResults({ success: true, feedback: builder });
  }

  timeString(totalSeconds) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor(totalSeconds / 60) % 60;
    const parts = [];
    if (hours > 0) parts.push(this.statString("hours", hours));
    if (minutes > 0) parts.push(this.statString("minutes", minutes));
    const seconds = this.statString("seconds", totalSeconds % 60);
    if (parts.length == 0) return seconds;
    return parts.join(i18n.__("_list_separator")) + i18n.__("_list_last_separator") + seconds;
  }

  statString(dictionaryLabel, value) {
    return i18n.__(dictionaryLabel + (value == 1 ? "_s" : "_p"), value);
  }
}

exports.CommandStats = CommandStats;
