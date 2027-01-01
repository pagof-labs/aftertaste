const { i18n } = require("../../../../../../../core/i18n");
const terminalStyles = require("../../../../../../ui/terminal/terminal-styles");
const { CharacterCharacterOnCharacter } = require("../../../../../adb/entities/character-character-on-character");
const { CharacterCharacterOnLocation } = require("../../../../../adb/entities/character-character-on-location");
const { CharacterCharacterOnThing } = require("../../../../../adb/entities/character-character-on-thing");
const { CharacterThingOnCharacter } = require("../../../../../adb/entities/character-thing-on-character");
const { CharacterThingOnLocation } = require("../../../../../adb/entities/character-thing-on-location");
const { CharacterThingOnThing } = require("../../../../../adb/entities/character-thing-on-thing");
const { ThingCharacterOnCharacter } = require("../../../../../adb/entities/thing-character-on-character");
const { ThingCharacterOnLocation } = require("../../../../../adb/entities/thing-character-on-location");
const { ThingCharacterOnThing } = require("../../../../../adb/entities/thing-character-on-thing");
const { ThingThingOnCharacter } = require("../../../../../adb/entities/thing-thing-on-character");
const { ThingThingOnLocation } = require("../../../../../adb/entities/thing-thing-on-location");
const { ThingThingOnThing } = require("../../../../../adb/entities/thing-thing-on-thing");
const { Variable } = require("../../../../../adb/entities/variable");
const { variableConsequences } = require("../../../../../adb/entities/variable-consequences");
const { WordEntityType } = require("../../../../../adb/entities/word");
const story = require("../../../../../game/story");
const { mainLog } = require("../../../../../utils/log");
const { findConsequences, hasConsequences, planConsequences, applyConsequences } = require("../../consequences");
const { describeRevealed, findHiddenContainers } = require("../../one/base/one-action-do");
const { TwoActionExecutor } = require("./two-action-executor");

class TwoActionEntityMap {
  static entityMap = {
    [WordEntityType.character]: {
      [WordEntityType.character]: {
        [WordEntityType.character]: CharacterCharacterOnCharacter,
        [WordEntityType.location]: CharacterCharacterOnLocation,
        [WordEntityType.thing]: CharacterCharacterOnThing,
        variable: variableConsequences.CharacterCharacterOnVariable,
      },
      [WordEntityType.thing]: {
        [WordEntityType.character]: CharacterThingOnCharacter,
        [WordEntityType.location]: CharacterThingOnLocation,
        [WordEntityType.thing]: CharacterThingOnThing,
        variable: variableConsequences.CharacterThingOnVariable,
      },
    },
    [WordEntityType.thing]: {
      [WordEntityType.character]: {
        [WordEntityType.character]: ThingCharacterOnCharacter,
        [WordEntityType.location]: ThingCharacterOnLocation,
        [WordEntityType.thing]: ThingCharacterOnThing,
        variable: variableConsequences.ThingCharacterOnVariable,
      },
      [WordEntityType.thing]: {
        [WordEntityType.character]: ThingThingOnCharacter,
        [WordEntityType.location]: ThingThingOnLocation,
        [WordEntityType.thing]: ThingThingOnThing,
        variable: variableConsequences.ThingThingOnVariable,
      },
    },
  };

  static get(complementType, supplementType) {
    return this.entityMap[complementType]?.[supplementType];
  }
}

class TwoActionDo extends TwoActionExecutor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  executePreamble() {
    this.subject = story.getMainCharacter();
    this.resolveComplement();
    this.checkComplement();
    this.resolveSupplement();
    this.checkSupplement();
    this.checkVerb();
  }

  executeMain() {
    // a variable has no statuses: only "put" and "give" can do something with it
    if ([this.complement, this.supplement].some((entity) => entity instanceof Variable)) {
      return this.buildResults({ success: false, feedback: this.cantDoThat() });
    }
    let verbCanonical = this.verb.getCanonical();
    let prepositionCanonical = this.preposition.getCanonical();
    let supplementStatus = this.supplement.getStatus();

    const entities = TwoActionEntityMap.get(this.cName.entityType, this.sName.entityType);
    const find = (finder, status, ofSupplement) =>
      Object.fromEntries(
        ["thing", "location", "character", "variable"].map((target) => [
          target,
          entities[target][finder](verbCanonical, status, prepositionCanonical, ofSupplement),
        ]),
      );
    // only the complement inherits. In each of its statuses, what is for the exact status of the supplement replaces what is for
    // any status, whatever the targets are and also if it is negated
    const consequences = findConsequences(this.complement, (status) => {
      const exact = find("findAllByParts", status, supplementStatus);
      if (hasConsequences(exact)) return exact;
      return find("findAllByAnySupplement", status, supplementStatus.getInitialStatus() ?? supplementStatus);
    });
    const plan = planConsequences(consequences);
    if (plan.isRefused) return this.refusedResults(plan.texts);
    if (hasConsequences(consequences)) this.doable = true;
    const hidden = findHiddenContainers([this.complement, this.supplement]);
    this.executeVerb();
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
    results.texts.push(...texts, ...describeRevealed(this.subject, hidden, refresh));
    return results;
  }

  /** What the verb does by itself, before the consequences. It is not called if their conditions stop the action */
  executeVerb() {}

  doneFeedback() {
    const complementText = this.nameText(this.cName, this.complementReference);
    const supplementText = this.nameText(this.sName, this.supplementReference);
    return i18n.__("done_2", this.verb.text, complementText, this.preposition.text, supplementText);
  }

  supplementNotInInventory() {
    return i18n.__("you_do_not_own", this.sName.getCanonical().text);
  }

  supplementNotInLocation() {
    return i18n.__("you_must_drop", this.sName.getCanonical().text);
  }

  noSuchSupplement() {
    return this.noSuchEntity(this.sName);
  }
}

exports.TwoActionDo = TwoActionDo;
