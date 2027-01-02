const { i18n } = require("../../../../../../core/i18n");
const { describeAmountsIn } = require("../../../../adb/amounts");
const { isInside } = require("../../../../adb/containers");
const { Thing } = require("../../../../adb/entities/thing");
const story = require("../../../../game/story");
const { ExecutionResults } = require("../../base/executor");
const { AllActionExecutor } = require("../one/all-action-executor");
const { OneActionFromTake } = require("../one/one-action-from-take");
const { TwoActionPut } = require("./two-action-put");

/** "take all from chest" and "put all in chest" */
class AllContainerExecutor extends AllActionExecutor {
  preposition;
  // the name of the container, as the player typed it. The answer to "which one?" changes it
  name;

  constructor(terminal, verb, preposition, name) {
    super(terminal, verb);
    this.preposition = preposition;
    this.name = name;
  }

  /**
   * Finds the container before the steps, so that the player is asked only once which one it is
   * @param {Function} executorClass - Of the steps
   * @param {(executor: Object) => void} resolve - Calls the methods of the executor which find the container and check it
   * @returns {{ executor: Object } | { results: ExecutionResults }} The results if it cannot be done, or not yet
   */
  findContainer(executorClass, resolve) {
    const executor = new executorClass(this.terminal, this.getWords(this.name));
    executor.subject = story.getMainCharacter();
    try {
      resolve(executor);
      return { executor };
    } catch (results) {
      if (!(results instanceof ExecutionResults)) throw results;
      return { results };
    }
  }

  getWords(name) {
    return {
      getVerb: () => this.verb,
      getComplement: () => null,
      getPreposition: () => this.preposition,
      getSupplement: () => name,
    };
  }

  /** The words of the steps, where the name can only mean the container which was found */
  getStepWords(container) {
    return this.getWords(Object.assign(Object.create(this.name), { chosen: container }));
  }
}

class TakeAllFromExecutor extends AllContainerExecutor {
  async execute() {
    const executorClass = OneActionFromTake;
    const { executor, results } = this.findContainer(executorClass, (found) => found.resolveContainer());
    if (results) return results;
    const { container, containerText } = executor;
    const { ContentsId: fromId } = container;
    const words = this.getStepWords(container);
    const isEmpty = container.findVisibleContents().length === 0 && describeAmountsIn(fromId).length === 0;
    const nothing = isEmpty ? `contents_${container.container}_empty` : "you_cant_take_from";
    return (
      (await this.moveAll({ executorClass, field: "takeable", fromId, words })) ??
      this.buildResults({ feedback: i18n.__(nothing, containerText) })
    );
  }
}

class PutAllExecutor extends AllContainerExecutor {
  async execute() {
    const executorClass = TwoActionPut;
    const { executor, results } = this.findContainer(executorClass, (found) => {
      found.resolveSupplement();
      found.checkSupplement();
    });
    if (results) return results;
    const { supplement, subject } = executor;
    // neither the bag itself, nor what the bag is in
    const accepts = (thing) => thing !== supplement && !isInside(supplement.LocationId, thing, Thing.findAll());
    const words = this.getStepWords(supplement);
    return (
      (await this.moveAll({ executorClass, field: "droppable", fromId: subject.InventoryId, words, accepts })) ??
      this.buildResults({ feedback: i18n.__("nothing_to_put") })
    );
  }
}

exports.PutAllExecutor = PutAllExecutor;
exports.TakeAllFromExecutor = TakeAllFromExecutor;
