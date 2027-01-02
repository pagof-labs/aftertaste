const { Location } = require("../../../../../adb/entities/location");
const { WordPosition } = require("../../../../../adb/entities/word");
const { isDarkHere } = require("../../../../../game/darkness");
const { OneActionExecutor } = require("../../one/base/one-action-executor");

class TwoActionExecutor extends OneActionExecutor {
  preposition;
  sName;
  supplement;
  supplementPlace;
  supplementReference;

  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.preposition = wordMap.getPreposition();
    this.sName = wordMap.getSupplement();
  }

  resolveSupplement() {
    const { name, entity, place, reference } = this.resolveName(this.sName, this.verb.supplementPosition);
    this.sName = name;
    this.supplement = entity;
    this.supplementPlace = place;
    this.supplementReference = reference;
  }

  checkSupplement() {
    if (this.supplement == null) {
      let locationSupplement = Location.findByName(this.sName.getCanonical().text);
      if (!isDarkHere() && locationSupplement != null && this.subject.LocationId == locationSupplement.id) {
        throw this.buildResults({ feedback: this.cantDoThat() });
      }
      throw this.buildResults({ feedback: this.noSuchSupplement() });
    } else if (this.supplement === this.subject && this.verb.supplementPosition == WordPosition.inventory) {
      throw this.buildResults({ feedback: this.thisCantDoThat() });
    } else if (this.verb.supplementPosition == WordPosition.inventory && !this.supplementPlace.isCarried) {
      throw this.buildResults({
        feedback: this.supplementNotInInventory(),
      });
    } else if (this.verb.supplementPosition == WordPosition.location && this.supplementPlace.isInInventory) {
      throw this.buildResults({
        feedback: this.supplementNotInLocation(),
      });
    } else if (!this.supplementPlace.isReachable) {
      throw this.buildResults({ feedback: this.notReachable(this.sName) });
    }
  }
}

exports.TwoActionExecutor = TwoActionExecutor;
