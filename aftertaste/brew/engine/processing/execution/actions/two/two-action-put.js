const { i18n } = require("../../../../../../core/i18n");
const { ACCESS, isInside } = require("../../../../adb/containers");
const { Thing } = require("../../../../adb/entities/thing");
const { Variable } = require("../../../../adb/entities/variable");
const { resolveAmount } = require("../amount");
const { receiveAmount } = require("./receive-amount");
const { TwoActionDo } = require("./base/two-action-do");

/** The particle of 箱に鍵を入れる and of 机に鍵を置く: Japanese does not distinguish "in" and "on" */
const PLACE_PARTICLE = "に";

/**
 * "put lamp in chest": moves a thing in a container, and then the consequences happen. If the second name is not a
 * container, or if it is closed, there are only the consequences
 */
class TwoActionPut extends TwoActionDo {
  /** Whether the names and the preposition ask to move something in a container, open or not */
  isAboutContainer() {
    const isMovable = this.complement instanceof Thing || this.complement instanceof Variable;
    if (!isMovable || !(this.supplement instanceof Thing)) return false;
    const preposition = this.preposition.getCanonical().text;
    const { container } = this.supplement;
    return Boolean(container) && [container, PLACE_PARTICLE].includes(preposition);
  }

  canMove() {
    return this.isAboutContainer() && this.supplement.getContentsAccess() === ACCESS.reachable;
  }

  /** Why the thing cannot be moved, or null */
  getObstacle() {
    const { text } = this.cName.getCanonical();
    // the author can have a verb "put" of their own, which does not require it
    if (!this.complementPlace.isCarried) return this.complementNotInInventory();
    if (!this.complement.droppable) return i18n.__("you_cant_drop", text);
    if (this.complement === this.supplement || isInside(this.supplement.LocationId, this.complement, Thing.findAll())) {
      return i18n.__("not_inside_itself", text);
    }
    if (this.complement.LocationId === this.supplement.ContentsId) {
      return i18n.__(this.complement.plural ? "already_there_p" : "already_there_s", text);
    }
    return null;
  }

  executeMain() {
    if (!this.canMove()) return super.executeMain();
    if (this.complement instanceof Variable) return this.executeAmount();
    const obstacle = this.getObstacle();
    if (obstacle) return this.buildResults({ feedback: obstacle });
    this.doable = true;
    return super.executeMain();
  }

  resolveAmount() {
    return this.canMove() ? resolveAmount(this, { exceptId: this.supplement.ContentsId }) : null;
  }

  executeAmount() {
    const { amount, sources, results } = this.resolveAmount();
    return results ?? receiveAmount(this, { amount, sources, toId: this.supplement.ContentsId });
  }

  executeVerb() {
    if (this.canMove()) this.complement.setLocation(this.supplement.getContents());
  }

  cantDoThat() {
    // only if it is closed: otherwise it would be possible
    if (!this.isAboutContainer() || this.canMove()) return super.cantDoThat();
    return i18n.__("you_cant_put_in", this.sName.getCanonical().text);
  }
}

exports.TwoActionPut = TwoActionPut;
