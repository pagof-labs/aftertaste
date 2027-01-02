const { i18n } = require("../../../../../../core/i18n");
const { findAmountsIn, getAmount } = require("../../../../adb/amounts");
const { Thing } = require("../../../../adb/entities/thing");
const { isDarkHere } = require("../../../../game/darkness");
const story = require("../../../../game/story");
const { ALL, createNameOf } = require("../../../parsing/names");
const { StepsExecutor } = require("../../base/steps-executor");
const { OneActionDrop } = require("./one-action-drop");
const { OneActionTake } = require("./one-action-take");

const VERBS = {
  take: { executorClass: OneActionTake, field: "takeable", nothing: "nothing_to_take" },
  drop: { executorClass: OneActionDrop, field: "droppable", nothing: "nothing_to_drop" },
};

/** "take all" and "drop all": a step for each thing, and then for the amounts of the variables */
class AllActionExecutor extends StepsExecutor {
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
    const isTaking = field === "takeable";
    if (isTaking && isDarkHere()) return this.buildResults({ feedback: i18n.__("too_dark") });
    const fromId = isTaking ? subject.LocationId : subject.InventoryId;
    const results = await this.moveAll({ executorClass, field, fromId });
    return results ?? this.buildResults({ feedback: i18n.__(nothing) });
  }

  /**
   * @param {Object} options
   * @param {Function} options.executorClass - Of each step
   * @param {string} options.field - Of the things which can be moved: "takeable" or "droppable"
   * @param {number} options.fromId - The location where they are, not in other containers
   * @param {Object} [options.words] - The other methods of the word map of the steps
   * @param {(thing: Thing) => boolean} [options.accepts] - Whether a thing must be moved
   * @returns {Promise<ExecutionResults|null>} Null if there is nothing to move
   */
  moveAll({ executorClass, field, fromId, words = {}, accepts = () => true }) {
    const isAvailable = (entity) =>
      entity instanceof Thing
        ? entity.LocationId === fromId && entity.visible && entity[field] && accepts(entity)
        : getAmount(entity, fromId) > 0;
    const createStep = (entity) => () => {
      const name = isAvailable(entity) && createNameOf(entity);
      if (!name) return null;
      // all the coins which are here, but not those on the table, as for the things
      if (!(entity instanceof Thing)) Object.assign(name, { quantity: ALL, fromId });
      return new executorClass(this.terminal, { ...words, getVerb: () => this.verb, getComplement: () => name });
    };
    return this.executeSteps([...Thing.findAll().filter(isAvailable), ...findAmountsIn(fromId)].map(createStep));
  }
}

exports.AllActionExecutor = AllActionExecutor;
