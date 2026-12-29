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
    EntityClass.findAllByParts = function (action, complementStatus, preposition, supplementStatus) {
      return EntityClass.findAllByWhere({
        ActionId: action.id,
        ComplementStatusId: complementStatus.id,
        PrepositionId: preposition.id,
        SupplementStatusId: supplementStatus.id,
      });
    };
  }
}

exports.ADBZeroActionConsequenceEntityDecorator = ADBZeroActionConsequenceEntityDecorator;
exports.ADBOneActionConsequenceEntityDecorator = ADBOneActionConsequenceEntityDecorator;
exports.ADBTwoActionConsequenceEntityDecorator = ADBTwoActionConsequenceEntityDecorator;
