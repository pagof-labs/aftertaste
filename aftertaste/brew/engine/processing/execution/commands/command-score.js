const { Executor } = require("../base/executor");
const { Variable } = require("../../../adb/entities/variable");
const { getEntityRepo } = require("../../../adb/aftertaste-adb");
const { consequenceTypes } = require("../../../adb/consequence-types");
const story = require("../../../game/story");
const { isSameVariable, SCORE_VARIABLES } = require("../../../utils/variable-names");
const { i18n } = require("../../../../../core/i18n");

const find = (name) => Variable.findAll().find((variable) => isSameVariable(variable.name, name));

const isChanged = ({ id }) =>
  consequenceTypes
    .filter(({ target }) => target === "variable")
    .some(({ type }) => getEntityRepo(type).findAll().some(({ VariableId }) => VariableId === id));

/** All the stories have the variables of the score: those which do not use them have no score */
const hasScore = (score, max) => score.value !== 0 || max.value !== 0 || isChanged(score);

class CommandScore extends Executor {
  async execute() {
    const score = find(SCORE_VARIABLES.score);
    const max = find(SCORE_VARIABLES.max);
    if (!hasScore(score, max)) return this.buildResults({ success: true, feedback: i18n.__("no_score") });

    const { turns } = story;
    const feedback =
      (max.value === 0 ? i18n.__("score", score.value) : i18n.__("score_of_max", score.value, max.value)) +
      i18n.__(turns === 1 ? "score_turns_s" : "score_turns_p", turns);
    return this.buildResults({ success: true, feedback });
  }
}

exports.CommandScore = CommandScore;
