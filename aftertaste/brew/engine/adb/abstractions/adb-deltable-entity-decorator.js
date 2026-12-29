const { deltas } = require("../../../../core/deltas");

class ADBDeltableEntityDecorator {
  static decorate(EntityClass, table, definition) {
    EntityClass.applyDelta = (name, delta) => {
      throw new Error(
        `Missing implementation of ${EntityClass.name}.applyDelta(name, delta) = (name, delta) => { ... }`
      );
    };

    EntityClass.prototype.toDelta = function () {
      throw new Error(`Missing implementation of ${EntityClass.name}.prototype.toDelta() = function() { ... }`);
    };

    EntityClass.afterSave = (instance) => {
      deltas.set(instance.toDelta());
    };
  }
}

exports.ADBDeltableEntityDecorator = ADBDeltableEntityDecorator;
