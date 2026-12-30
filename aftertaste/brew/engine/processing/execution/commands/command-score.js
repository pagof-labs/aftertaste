const { Executor } = require("../base/executor");
const { Variable } = require("../../../adb/entities/variable");
const story = require("../../../game/story");
const { isSameVariable, SCORE_VARIABLES } = require("../../../utils/variable-names");
const { i18n } = require("../../../../../core/i18n");

const getValue = (name) => Variable.findAll().find((variable) => isSameVariable(variable.name, name))?.value;

class CommandScore extends Executor {
  async execute() {
    const score = getValue(SCORE_VARIABLES.score);
    if (score === undefined) return this.buildResults({ success: true, feedback: i18n.__("no_score") });

    const max = getValue(SCORE_VARIABLES.max);
    const { turns } = story;
    const feedback =
      (max === undefined ? i18n.__("score", score) : i18n.__("score_of_max", score, max)) +
      i18n.__(turns === 1 ? "score_turns_s" : "score_turns_p", turns);
    return this.buildResults({ success: true, feedback });
  }
}

exports.CommandScore = CommandScore;
