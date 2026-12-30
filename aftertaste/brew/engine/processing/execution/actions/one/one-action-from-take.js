const { i18n } = require("../../../../../../core/i18n");
const { ACCESS } = require("../../../../adb/containers");
const { Thing } = require("../../../../adb/entities/thing");
const story = require("../../../../game/story");
const { OneActionTake } = require("./one-action-take");

/** "take lamp from chest": the same as "take lamp", but the lamp can only be the one in the chest */
class OneActionFromTake extends OneActionTake {
  executePreamble() {
    this.subject = story.getMainCharacter();
    // the container first, because it decides what the other name can mean
    this.resolveContainer();
    this.resolveComplement();
    this.checkComplement();
    this.checkVerb();
  }

  resolveContainer() {
    const { name, entity, place } = this.resolveName(this.wordMap.getSupplement());
    if (!entity) throw this.buildResults({ feedback: this.noSuchEntity(name) });
    const isContainer = entity instanceof Thing && entity.container;
    if (!isContainer) throw this.buildResults({ feedback: this.thisCantDoThat() });
    if (!place.isReachable) throw this.buildResults({ feedback: this.notReachable(name) });
    this.container = entity;
    this.containerText = name.getCanonical().text;
    // not that the thing is not there: the player cannot know it
    if (entity.getContentsAccess() === ACCESS.hidden) {
      throw this.buildResults({ feedback: i18n.__("you_cant_take_from", this.containerText) });
    }
  }

  noSuchComplement() {
    // what the player typed: the canonical word could reveal the name of a character
    return i18n.__(`cant_see_${this.container.container}`, this.cName.text, this.containerText);
  }
}

exports.OneActionFromTake = OneActionFromTake;
