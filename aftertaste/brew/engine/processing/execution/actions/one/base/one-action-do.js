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
const { ACCESS } = require("../../../../../adb/containers");
const { Thing } = require("../../../../../adb/entities/thing");
const story = require("../../../../../game/story");
const { mainLog } = require("../../../../../utils/log");
const { findConsequences, hasConsequences, planConsequences, applyConsequences } = require("../../consequences");
const { findNameable } = require("../../../../parsing/names");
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

/** Which of the entities are containers whose contents are hidden, before an action which can show them */
const findHiddenContainers = (entities) =>
  entities.filter((entity) => entity instanceof Thing && entity.getContentsAccess() === ACCESS.hidden);

/**
 * What the player discovers in the containers which an action has opened
 * @param {Object} subject - The main character
 * @param {Thing[]} hidden - From findHiddenContainers
 * @param {boolean} refresh - Whether the location is described again, with the contents of what is not carried
 * @returns {string[]}
 */
function describeRevealed(subject, hidden, refresh) {
  if (hidden.length === 0) return [];
  // the action can also have moved or hidden them
  const nameable = findNameable(subject);
  const isShown = (thing) => nameable.some(({ entity, isCarried }) => entity === thing && (isCarried || !refresh));
  return Thing.describeContents(hidden.filter(isShown), true);
}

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
    const hidden = findHiddenContainers([this.complement]);
    this.executeVerb();
    if (hasConsequences(consequences)) this.doable = true;
    const { refresh, texts, transition, finale } = applyConsequences(plan);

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
    results.texts.push(...texts, ...this.describeRevealed(hidden, refresh));
    return results;
  }

  /** The lines about the contents which were hidden before the action */
  describeRevealed(hidden, refresh) {
    return describeRevealed(this.subject, hidden, refresh);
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
exports.findHiddenContainers = findHiddenContainers;
exports.describeRevealed = describeRevealed;
