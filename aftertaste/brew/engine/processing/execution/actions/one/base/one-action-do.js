const { i18n } = require("../../../../../../../core/i18n");
const terminalStyles = require("../../../../../../ui/terminal/terminal-styles");
const { CharacterOnCharacter } = require("../../../../../adb/entities/character-on-character");
const { CharacterOnLocation } = require("../../../../../adb/entities/character-on-location");
const { CharacterOnThing } = require("../../../../../adb/entities/character-on-thing");
const { ThingOnCharacter } = require("../../../../../adb/entities/thing-on-character");
const { ThingOnLocation } = require("../../../../../adb/entities/thing-on-location");
const { ThingOnThing } = require("../../../../../adb/entities/thing-on-thing");
const { variableConsequences } = require("../../../../../adb/entities/variable-consequences");
const { WordEntityType } = require("../../../../../adb/entities/word");
const story = require("../../../../../game/story");
const { mainLog } = require("../../../../../utils/log");
const { findConsequences, hasConsequences, planConsequences, applyConsequences } = require("../../consequences");
const { OneActionExecutor } = require("./one-action-executor");

/** The entities of the consequences, by type of the complement and of the target */
const CONSEQUENCES = {
  [WordEntityType.thing]: {
    thing: ThingOnThing,
    location: ThingOnLocation,
    character: ThingOnCharacter,
    variable: variableConsequences.ThingOnVariable,
  },
  [WordEntityType.character]: {
    thing: CharacterOnThing,
    location: CharacterOnLocation,
    character: CharacterOnCharacter,
    variable: variableConsequences.CharacterOnVariable,
  },
};

class OneActionDo extends OneActionExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executePreamble() {
    this.subject = story.getMainCharacter();
    this.resolveComplement();
    this.checkComplement();
    this.checkVerb();
  }

  executeMain() {
    let verbCanonical = this.verb.getCanonical();
    const entities = CONSEQUENCES[this.cName.entityType];
    const consequences = entities
      ? findConsequences(this.complement, (status) => ({
          thing: entities.thing.findAllByParts(verbCanonical, status),
          location: entities.location.findAllByParts(verbCanonical, status),
          character: entities.character.findAllByParts(verbCanonical, status),
          variable: entities.variable.findAllByParts(verbCanonical, status),
        }))
      : { thing: [], location: [], character: [], variable: [] };
    const plan = planConsequences(consequences);
    if (plan.isRefused) return this.refusedResults(plan.texts);
    this.executeVerb();
    if (hasConsequences(consequences)) this.doable = true;
    const { refresh, texts, transition, finale } = applyConsequences(plan.consequences);

    let results = null;
    if (this.doable) {
      results = this.buildResults({
        success: true,
        refresh: refresh,
        feedback: this.doneFeedback(),
        transition: transition,
        finale: finale,
      });
    } else {
      results = this.buildResults({
        success: false,
        refresh: refresh,
        feedback: this.cantDoThat(),
        transition: transition,
        finale: finale,
        style: terminalStyles.ERROR,
      });
    }
    results.texts.push(...texts);
    return results;
  }

  /** What the verb does by itself, before the consequences. It is not called if their conditions stop the action */
  executeVerb() {}

  doneFeedback() {
    return i18n.__("done_1", this.verb.getCanonical().text, this.nameText(this.cName, this.complementReference));
  }

  complementNotInLocation() {
    return i18n.__("you_must_drop", this.cName.getCanonical().text);
  }
}

exports.OneActionDo = OneActionDo;
