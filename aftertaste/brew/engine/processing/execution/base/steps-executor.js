const story = require("../../../game/story");
const { Executor } = require("./executor");

/** An action made of steps, each of them the same as a command of its own: see executeSteps */
class StepsExecutor extends Executor {
  /**
   * Executes the steps one after the other, as only one action. It stops when one fails, when the player must see what happened
   * before going on, and when the main character moves
   * @param {Array<() => Executor|null>} steps - Each one is called just before its turn, because the consequences of a step can
   *   move or hide what the next ones are about: then it returns null, and it is skipped
   * @returns {Promise<ExecutionResults|null>} Null if there was nothing to do
   */
  async executeSteps(steps) {
    const subject = story.getMainCharacter();
    const locationId = subject.LocationId;
    const done = [];
    let last = null;
    for (const createExecutor of steps) {
      const executor = createExecutor();
      if (!executor) continue;
      last = executor;
      const results = await executor.execute();
      done.push(results);
      // only one text group can be shown
      const isInterrupted = this.terminal.findFinale(results) || this.terminal.findTransition(results);
      if (!results.success || results.question || isInterrupted || subject.LocationId !== locationId) break;
    }
    if (done.length === 0) return null;

    const { transition, finale } = done.at(-1);
    const refresh = done.some((results) => results.refresh);
    const results = this.buildResults({ success: done.some(({ success }) => success), refresh, transition, finale });
    results.steps = done;
    // a step can ask something which was not ambiguous before the others. Its answer is only about that step
    const { question } = done.at(-1);
    if (question) results.question = { ...question, executor: last };
    return results;
  }
}

exports.StepsExecutor = StepsExecutor;
