const { Location } = require("../../../../../adb/entities/location");
const { WordPosition } = require("../../../../../adb/entities/word");
const { OneActionExecutor } = require("../../one/base/one-action-executor");

class TwoActionExecutor extends OneActionExecutor {
  preposition;
  sName;
  supplement;
  supplementIsInInventory;
  supplementReference;

  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
    this.preposition = wordMap.getPreposition();
    this.sName = wordMap.getSupplement();
  }

  resolveSupplement() {
    const { name, entity, isInInventory, reference } = this.resolveName(this.sName, this.verb.supplementPosition);
    this.sName = name;
    this.supplement = entity;
    this.supplementIsInInventory = isInInventory;
    this.supplementReference = reference;
  }

  checkSupplement() {
    if (this.supplement == null) {
      let locationSupplement = Location.findByName(this.sName.getCanonical().text);
      if (locationSupplement != null && this.subject.LocationId == locationSupplement.id) {
        throw this.buildResults({ feedback: this.cantDoThat() });
      }
      throw this.buildResults({ feedback: this.noSuchSupplement() });
    } else if (this.verb.supplementPosition == WordPosition.inventory && !this.supplementIsInInventory) {
      throw this.buildResults({
        feedback: this.supplementNotInInventory(),
      });
    } else if (this.verb.supplementPosition == WordPosition.location && this.supplementIsInInventory) {
      throw this.buildResults({
        feedback: this.supplementNotInLocation(),
      });
    }
  }
}

exports.TwoActionExecutor = TwoActionExecutor;
