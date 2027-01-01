class ADBZeroActionConsequenceEntityDecorator {
  static decorate(EntityClass, table, definition) {
    EntityClass.findAllByParts = function (action, status) {
      return EntityClass.findAllByWhere({
        ActionId: action.id,
        StatusId: status.id,
      });
    };
  }
}

/** What happens without a command */
class ADBTimedConsequenceEntityDecorator {
  static decorate(EntityClass, table, definition) {
    EntityClass.findAllByParts = function (moment, status) {
      return EntityClass.findAllByWhere({
        moment,
        StatusId: status.id,
      });
    };
  }
}

/** What something does when it receives an amount of a variable */
class ADBReceiveConsequenceEntityDecorator {
  static decorate(EntityClass, table, definition) {
    EntityClass.findAllByParts = function (action, status, variable) {
      return EntityClass.findAllByWhere({
        ActionId: action.id,
        StatusId: status.id,
        GivenVariableId: variable.id,
      });
    };
  }
}

class ADBOneActionConsequenceEntityDecorator {
  static decorate(EntityClass, table, definition) {
    EntityClass.findAllByParts = function (action, complementStatus) {
      return EntityClass.findAllByWhere({
        ActionId: action.id,
        ComplementStatusId: complementStatus.id,
      });
    };
  }
}

class ADBTwoActionConsequenceEntityDecorator {
  static decorate(EntityClass, table, definition) {
    const findAll = (action, complementStatus, preposition, supplementStatus) =>
      EntityClass.findAllByWhere({
        ActionId: action.id,
        ComplementStatusId: complementStatus.id,
        PrepositionId: preposition.id,
        SupplementStatusId: supplementStatus.id,
      });

    /** Those for the exact status of the supplement */
    EntityClass.findAllByParts = (...parts) =>
      findAll(...parts).filter(({ anySupplementStatus }) => !anySupplementStatus);

    /** Those for any status of the supplement, whose last part is its initial status */
    EntityClass.findAllByAnySupplement = (...parts) =>
      findAll(...parts).filter(({ anySupplementStatus }) => anySupplementStatus);
  }
}

exports.ADBZeroActionConsequenceEntityDecorator = ADBZeroActionConsequenceEntityDecorator;
exports.ADBTimedConsequenceEntityDecorator = ADBTimedConsequenceEntityDecorator;
exports.ADBReceiveConsequenceEntityDecorator = ADBReceiveConsequenceEntityDecorator;
exports.ADBOneActionConsequenceEntityDecorator = ADBOneActionConsequenceEntityDecorator;
exports.ADBTwoActionConsequenceEntityDecorator = ADBTwoActionConsequenceEntityDecorator;
