const { i18n } = require("../../../../../../../core/i18n");
const { Location } = require("../../../../../adb/entities/location");
const { ZeroActionExecutor } = require("../../zero/base/zero-action-executor");
const { ucFirst } = require("../../../../../utils/utils");
const { WordEntityType, WordPosition } = require("../../../../../adb/entities/word");
const { Character } = require("../../../../../adb/entities/character");
const conversation = require("../../../../parsing/conversation");
const { askWhichOne, findCandidates, getReplyName } = require("../../../../parsing/names");

class OneActionExecutor extends ZeroActionExecutor {
  cName;
  complement;
  complementIsInInventory;
  complementReference;

  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.cName = wordMap.getComplement();
  }

  /**
   * Finds what a name means. If it can be more than one thing, throws the results which ask the player
   * @returns {{ name: Object, entity: Object|null, isInInventory: boolean, reference: string|undefined }}
   */
  resolveName(name, position) {
    const candidates = findCandidates(name, this.subject, position);
    if (candidates.length > 1) {
      const question = askWhichOne(name, candidates);
      const results = this.buildResults({ success: true, feedback: question.text });
      results.question = question;
      throw results;
    }
    if (candidates.length === 0) return { name, entity: null, isInInventory: false };

    const [{ entity, isInInventory }] = candidates;
    // read before the consequences, which can change it: the reply uses the name known when the command is given
    const reference = entity instanceof Character ? entity.getReference() : undefined;
    return { name: getReplyName(name, entity), entity, isInInventory, reference };
  }

  resolveComplement() {
    const { name, entity, isInInventory, reference } = this.resolveName(this.cName, this.verb.complementPosition);
    this.cName = name;
    this.complement = entity;
    this.complementIsInInventory = isInInventory;
    this.complementReference = reference;
    if (entity) conversation.referent = { name, entity };
  }

  checkComplement() {
    if (this.complement == null) {
      let locationComplement = Location.findByName(this.cName.getCanonical().text);
      if (locationComplement != null && this.subject.LocationId == locationComplement.id) {
        throw this.buildResults({ feedback: this.cantDoThat() });
      }
      throw this.buildResults({ feedback: this.noSuchComplement() });
    } else if (this.verb.complementPosition == WordPosition.inventory && !this.complementIsInInventory) {
      throw this.buildResults({
        feedback: this.complementNotInInventory(),
      });
    } else if (this.verb.complementPosition == WordPosition.location && this.complementIsInInventory) {
      throw this.buildResults({
        feedback: this.complementNotInLocation(),
      });
    }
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
    let cNameCanonicalText = this.cName.getCanonical().text;
    switch (this.cName.entityType) {
      case "character":
        return this.noSuchCharacter(this.cName);

      case "location":
        return i18n.__("cant_see_location", cNameCanonicalText);

      default:
        return i18n.__("cant_see_thing", cNameCanonicalText);
    }
  }
}

exports.OneActionExecutor = OneActionExecutor;
