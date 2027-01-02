const { i18n } = require("../../../../../../../core/i18n");
const { Location } = require("../../../../../adb/entities/location");
const { ExecutionResults } = require("../../../base/executor");
const { ZeroActionExecutor } = require("../../zero/base/zero-action-executor");
const { ucFirst } = require("../../../../../utils/utils");
const { WordEntityType, WordPosition } = require("../../../../../adb/entities/word");
const { Character } = require("../../../../../adb/entities/character");
const { Variable } = require("../../../../../adb/entities/variable");
const { isDarkHere } = require("../../../../../game/darkness");
const conversation = require("../../../../parsing/conversation");
const { askWhichOne, findCandidates, getReplyName } = require("../../../../parsing/names");

class OneActionExecutor extends ZeroActionExecutor {
  cName;
  complement;
  complementPlace;
  complementReference;
  // if it is not null, the complement can only be something inside this thing
  container = null;

  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.cName = wordMap.getComplement();
  }

  /**
   * Finds what a name means. If it can be more than one thing, throws the results which ask the player
   * @returns {{ name: Object, entity: Object|null, place: Object, reference: string|undefined }} place is where
   *   the entity is: see findNameable
   */
  resolveName(name, position, container = null) {
    const candidates = findCandidates(name, this.subject, position, container);
    if (candidates.length > 1) {
      const question = askWhichOne(name, candidates);
      const results = this.buildResults({ success: true, feedback: question.text });
      results.question = question;
      throw results;
    }
    if (candidates.length === 0) return { name, entity: null, place: null };

    const [place] = candidates;
    const { entity } = place;
    // "take 5 lamps": a thing is only one
    if (name.quantity != null && name.quantity !== 1 && !(entity instanceof Variable)) {
      throw this.buildResults({ feedback: i18n.__("cannot_count", name.getCanonical().text) });
    }
    // read before the consequences, which can change it: the reply uses the name known when the command is given
    const reference = entity instanceof Character ? this.getReference(entity) : undefined;
    return { name: getReplyName(name, entity), entity, place, reference };
  }

  /** How a reply calls a character: the main one is "yourself", unless the author wrote something else */
  getReference(character) {
    if (character !== this.subject) return character.getReference();
    return character.getWrittenReference() ?? i18n.__("yourself");
  }

  /** What the player would be asked, without doing anything: the results of the question, or null */
  findQuestion() {
    try {
      this.executePreamble();
    } catch (results) {
      if (!(results instanceof ExecutionResults)) throw results;
      return results.question ? results : null;
    }
    const amount = this.complement instanceof Variable ? this.resolveAmount() : null;
    return amount?.results?.question ? amount.results : null;
  }

  /** For the verbs which move the amounts of the variables: see amount.js. Null if it cannot be done */
  resolveAmount() {
    return null;
  }

  resolveComplement() {
    const { name, entity, place, reference } = this.resolveName(
      this.cName,
      this.verb.complementPosition,
      this.container,
    );
    this.cName = name;
    this.complement = entity;
    this.complementPlace = place;
    this.complementReference = reference;
    if (entity && !name.isMe) conversation.referent = { name, entity };
  }

  checkComplement() {
    if (this.complement == null) {
      let locationComplement = Location.findByName(this.cName.getCanonical().text);
      if (!isDarkHere() && locationComplement != null && this.subject.LocationId == locationComplement.id) {
        throw this.buildResults({ feedback: this.cantDoThat() });
      }
      throw this.buildResults({ feedback: this.noSuchComplement() });
    } else if (this.complement === this.subject && this.verb.complementPosition == WordPosition.inventory) {
      throw this.buildResults({ feedback: this.thisCantDoThat() });
    } else if (this.verb.complementPosition == WordPosition.inventory && !this.complementPlace.isCarried) {
      throw this.buildResults({
        feedback: this.complementNotInInventory(),
      });
    } else if (this.verb.complementPosition == WordPosition.location && this.complementPlace.isInInventory) {
      throw this.buildResults({
        feedback: this.complementNotInLocation(),
      });
    } else if (this.needsReach() && !this.complementPlace.isReachable) {
      throw this.buildResults({ feedback: this.notReachable(this.cName) });
    }
  }

  /** Whether the player must reach the complement: what is in a glass case can only be examined */
  needsReach() {
    return true;
  }

  notReachable(name) {
    return i18n.__("you_cant_reach", name.getCanonical().text);
  }

  /**
   * A name as it appears inside a feedback: "the key", but "Lazlo"
   * @param {Word} name
   * @param {string} [characterReference] - how the character is called, if the name is the one of a character
   */
  nameText(name, characterReference) {
    const text = name.getCanonical().text;
    return name.entityType == WordEntityType.character
      ? characterReference ?? ucFirst(text)
      : i18n.__("_definite", text);
  }

  noSuchCharacter(name) {
    const canonical = name.getCanonical();
    const reference = Character.findByCanonical(canonical)?.getReference();
    return i18n.__("cant_see_character", ucFirst(reference ?? canonical.text));
  }

  complementNotInInventory() {
    return i18n.__("you_do_not_own", this.cName.getCanonical().text);
  }

  noSuchComplement() {
    return this.noSuchEntity(this.cName);
  }

  /** What a name means is not here. In the dark, the player cannot know if it is */
  noSuchEntity(name) {
    if (isDarkHere()) return i18n.__("too_dark");
    const canonicalText = name.getCanonical().text;
    switch (name.entityType) {
      case "character":
        return this.noSuchCharacter(name);

      case "location":
        return i18n.__("cant_see_location", canonicalText);

      default:
        return i18n.__("cant_see_thing", canonicalText);
    }
  }
}

exports.OneActionExecutor = OneActionExecutor;
