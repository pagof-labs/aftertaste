const { variableConsequences } = require("../../../../../adb/entities/variable-consequences");
const { zeroActionConsequences } = require("../../../../../adb/entities/zero-action-consequences");
const { Thing } = require("../../../../../adb/entities/thing");
const { findConsequences, hasConsequences, planConsequences, applyConsequences } = require("../../consequences");
const { ZeroActionExecutor } = require("./zero-action-executor");

/** A verb without a complement which has no executor of its own: the possibilities or the consequences of the statuses allow it */
class ZeroActionDo extends ZeroActionExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  buildPossibilityCheckResults(possibility) {
    if (possibility.possible) this.doable = true;
    return super.buildPossibilityCheckResults(possibility);
  }

  /** Those of the location, of the inventory and of the main character, as for the possibilities. All of them apply */
  findConsequences() {
    const verbCanonical = this.verb.getCanonical();
    const find = (owner) => {
      const name = `Zero${owner.constructor.name}On`;
      return findConsequences(owner, (status) => ({
        thing: zeroActionConsequences[`${name}Thing`].findAllByParts(verbCanonical, status),
        location: zeroActionConsequences[`${name}Location`].findAllByParts(verbCanonical, status),
        character: zeroActionConsequences[`${name}Character`].findAllByParts(verbCanonical, status),
        variable: variableConsequences[`${name}Variable`].findAllByParts(verbCanonical, status),
      }));
    };
    const owners = [
      this.subject.getLocation(),
      ...Thing.findAllByWhere({ LocationId: this.subject.getInventory().id }),
      this.subject,
    ];
    const found = owners.filter((owner) => owner.getStatus()).map(find);
    return {
      thing: found.flatMap(({ thing }) => thing),
      location: found.flatMap(({ location }) => location),
      character: found.flatMap(({ character }) => character),
      variable: found.flatMap(({ variable }) => variable),
    };
  }

  executeMain() {
    const consequences = this.findConsequences();
    if (hasConsequences(consequences)) this.doable = true;
    if (!this.doable) return this.buildResults({ success: false, feedback: this.cantDoThat() });

    const plan = planConsequences(consequences);
    if (plan.isRefused) return this.refusedResults(plan.texts);
    const { texts, ...changes } = applyConsequences(plan.consequences);
    const results = this.buildResults({ success: true, feedback: this.doneFeedback(), ...changes });
    results.texts.push(...texts);
    return results;
  }
}

exports.ZeroActionDo = ZeroActionDo;
