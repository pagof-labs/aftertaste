const { i18n } = require("../../../../../../core/i18n");
const { findAmountsIn, getAmount } = require("../../../../adb/amounts");
const { Thing } = require("../../../../adb/entities/thing");
const story = require("../../../../game/story");
const { ALL, createNameOf } = require("../../../parsing/names");
const { Executor } = require("../../base/executor");
const { OneActionDrop } = require("./one-action-drop");
const { OneActionTake } = require("./one-action-take");

const VERBS = {
  take: { executorClass: OneActionTake, field: "takeable", nothing: "nothing_to_take" },
  drop: { executorClass: OneActionDrop, field: "droppable", nothing: "nothing_to_drop" },
};

/** "take all" and "drop all": the same as a command for each thing, and then for the amounts of the variables, but it is only one action */
class AllActionExecutor extends Executor {
  verb;

  constructor(terminal, verb) {
    super(terminal);
    this.verb = verb;
  }

  /** Whether a verb can be used with "all" */
  static accepts(verb) {
    return Object.hasOwn(VERBS, verb.getCanonical().text);
  }

  async execute() {
    const { executorClass, field, nothing } = VERBS[this.verb.getCanonical().text];
    const subject = story.getMainCharacter();
    const locationId = subject.LocationId;
    const fromId = field === "takeable" ? locationId : subject.getInventory().id;
    // the consequences of a thing can move or hide the next ones
    const isAvailable = (entity) =>
      entity instanceof Thing
        ? entity.LocationId === fromId && entity.visible && entity[field]
        : getAmount(entity, fromId) > 0;

    const steps = [];
    for (const entity of [...Thing.findAll().filter(isAvailable), ...findAmountsIn(fromId)]) {
      const name = isAvailable(entity) && createNameOf(entity);
      if (!name) continue;
      // all the coins which are here, but not those on the table, as for the things
      if (!(entity instanceof Thing)) Object.assign(name, { quantity: ALL, fromId });
      const wordMap = { getVerb: () => this.verb, getComplement: () => name };
      const results = await new executorClass(this.terminal, wordMap).execute();
      steps.push(results);
      // the player must see what happened before going on, and only one text group can be shown
      const isInterrupted = this.terminal.findFinale(results) || this.terminal.findTransition(results);
      if (!results.success || isInterrupted || subject.LocationId !== locationId) break;
    }
    if (steps.length === 0) return this.buildResults({ feedback: i18n.__(nothing) });

    const { transition, finale } = steps.at(-1);
    const refresh = steps.some((results) => results.refresh);
    const results = this.buildResults({ success: steps.some(({ success }) => success), refresh, transition, finale });
    results.steps = steps;
    return results;
  }
}

exports.AllActionExecutor = AllActionExecutor;
