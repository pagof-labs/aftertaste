const { i18n } = require("../../../../../../../core/i18n");
const { LocationStatusPossibility } = require("../../../../../adb/entities/location-status-possibility");
const { ThingStatusPossibility } = require("../../../../../adb/entities/thing-status-possibility");
const { CharacterStatusPossibility } = require("../../../../../adb/entities/character-status-possibility");
const story = require("../../../../../game/story");
const { ucFirst } = require("../../../../../utils/utils");
const { Executor, ExecutionResults } = require("../../../base/executor");
const { mainLog } = require("../../../../../utils/log");

class ZeroActionExecutor extends Executor {
  verb;
  subject;
  additionalFeedback;
  possibilityFeedback;
  doable;

  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.verb = wordMap.getVerb();
  }

  set doable(value) {
    this.doable = value;
  }

  executePreamble() {
    this.subject = story.getMainCharacter();
    this.checkVerb();
  }

  doneFeedback() {
    return i18n.__("done_0");
  }

  alreadyDoneFeedback() {
    return i18n.__("already_done_0");
  }

  cantDoThat() {
    return this.thisCantDoThat();
  }

  thisCantDoThat() {
    return i18n.__("you_cant_do_that");
  }

  /**
   * The results of an action which the conditions of its consequences stop
   * @param {string[]} texts - What the author wrote instead of the message of the engine. It can be empty
   */
  refusedResults(texts) {
    const results = ExecutionResults.from({ success: false, feedback: texts.length > 0 ? null : this.cantDoThat() });
    results.texts.push(...texts);
    return results;
  }

  checkVerb() {
    let locationConclusion = null;
    let locationPossibilities = LocationStatusPossibility.findAllByLocation(this.subject.getLocation());
    const verbCanonicalId = this.verb.getCanonical().CanonicalId;
    for (let possibility of locationPossibilities) {
      if (possibility.getAction().CanonicalId == verbCanonicalId) {
        locationConclusion = possibility;
      }
    }
    let thingConclusion = null;
    let thingPossibilities = ThingStatusPossibility.findAllByInventory(this.subject.getInventory());
    for (let possibility of thingPossibilities) {
      if (possibility.getAction().CanonicalId == verbCanonicalId) {
        thingConclusion = possibility;
      }
    }
    let characterConclusion = null;
    let characterPossibilities = CharacterStatusPossibility.findAllByCharacter(this.subject);
    for (let possibility of characterPossibilities) {
      if (possibility.getAction().CanonicalId == verbCanonicalId) {
        characterConclusion = possibility;
      }
    }
    let conclusion = null;

    if (locationConclusion != null) {
      if (locationConclusion.important) {
        throw this.buildPossibilityCheckResults(locationConclusion);
      }
      conclusion = locationConclusion;
    }

    if (thingConclusion != null) {
      if (thingConclusion.important) {
        throw this.buildPossibilityCheckResults(thingConclusion);
      }
      if (conclusion == null || (!conclusion.possible && !thingConclusion.possible)) {
        conclusion = thingConclusion;
      }
    }

    if (characterConclusion != null) {
      if (characterConclusion.important) {
        throw this.buildPossibilityCheckResults(characterConclusion);
      }
      if (thingConclusion == null || !thingConclusion.possible) {
        if (conclusion == null || (!conclusion.possible && !characterConclusion.possible))
          conclusion = characterConclusion;
      }
    }

    if (conclusion != null) {
      let results = this.buildPossibilityCheckResults(conclusion);
      if (results) {
        throw results;
      }
    }
  }

  buildPossibilityCheckResults(possibility) {
    let results = null;
    if (!possibility.possible) {
      if (possibility.feedback != null && possibility.feedback.length > 0)
        this.possibilityFeedback = possibility.feedback;
      results = this.buildResults({
        success: false,
        feedback: this.thisCantDoThat(),
      });
      results.texts.push(this.possibilityFeedback);
    } else {
      this.possibilityFeedback = possibility.feedback;
    }
    return results;
  }
}

exports.ZeroActionExecutor = ZeroActionExecutor;
