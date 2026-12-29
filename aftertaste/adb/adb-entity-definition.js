const { mainLog, LogLevel } = require("../brew/engine/utils/log");
const { ADB, DataTypes, Constraints, ADB_ID } = require("./adb");

class ADBEntityDecorator {
  static decorate(EntityClass, table, definition) {
    Object.defineProperty(EntityClass, "name", { value: table, writable: false });

    EntityClass.create = (data) => {
      let row = new EntityClass();
      for (const column in definition) {
        if (column != ADB_ID) {
          if (data && data.hasOwnProperty(column)) {
            row[column] = data[column];
          } else {
            // Default boolean fields to false, others to null
            const columnType = definition[column] & DataTypes.MASK;
            row[column] = columnType === DataTypes.BOOLEAN ? false : null;
          }
        }
      }
      ADB.insert(EntityClass.name, row);
      if (typeof EntityClass.afterSave === "function") {
        EntityClass.afterSave(row);
      }
      return row;
    };

    EntityClass.findById = (id) => {
      return ADB.findById(table, id);
    };

    EntityClass.findByField = (field, value) => {
      try {
        return ADB.findByField(table, field, value);
      } catch (e) {
        mainLog(LogLevel.ERROR, e);
        throw e;
      }
    };

    EntityClass.findAllByField = (field, value) => {
      try {
        return ADB.findAllByField(table, field, value);
      } catch (e) {
        mainLog(LogLevel.ERROR, e);
        throw e;
      }
    };

    EntityClass.findByWhere = (where) => {
      try {
        return ADB.findByWhere(table, where);
      } catch (e) {
        mainLog(LogLevel.ERROR, e);
        throw e;
      }
    };

    EntityClass.findAllByWhere = (where) => {
      try {
        return ADB.findAllByWhere(table, where);
      } catch (e) {
        mainLog(LogLevel.ERROR, e);
        throw e;
      }
    };

    EntityClass.findByPredicate = (predicate) => {
      try {
        return ADB.findByPredicate(table, predicate);
      } catch (e) {
        mainLog(LogLevel.ERROR, e);
        throw e;
      }
    };

    EntityClass.findAllByPredicate = (predicate) => {
      try {
        return ADB.findAllByPredicate(table, predicate);
      } catch (e) {
        mainLog(LogLevel.ERROR, e);
        throw e;
      }
    };

    EntityClass.findAll = () => {
      try {
        return ADB.findAll(table);
      } catch (e) {
        mainLog(LogLevel.ERROR, e);
        throw e;
      }
    };

    /////////////////////////////////////////////////////////////////////////////

    EntityClass.truncate = () => {
      ADB.truncateTable(table);
    };

    /////////////////////////////////////////////////////////////////////////////

    EntityClass.belongsTo = (ForeignEntity, options = {}) => {
      const as = options?.as;
      const foreignTable = as ? as : ForeignEntity.name;
      const foreignTableId = `${as ? as : foreignTable}Id`;
      ADB.initBy(table, foreignTableId);
      EntityClass.prototype[`get${foreignTable}`] = function () {
        return ADB.getBy(ForeignEntity.name, ADB_ID, this[foreignTableId]);
      };
      EntityClass.prototype[`set${foreignTable}`] = function (row) {
        ADB.setForeignKey(table, foreignTableId, this, row ? row.id : null);
        if (typeof EntityClass.afterSave === "function") {
          EntityClass.afterSave(this);
        }
      };
    };

    EntityClass.hasMany = (ForeignEntity, options) => {
      const as = options?.as;
      const foreignTable = as ? as : ForeignEntity.name;
      const tableId = `${table}Id`;
      EntityClass.prototype[`get${foreignTable}s`] = function () {
        return ADB.getAllBy(foreignTable, tableId, this.id);
      };
    };

    /////////////////////////////////////////////////////////////////////////////

    EntityClass.prototype.update = function (data) {
      ADB.update(table, this, data);
      if (typeof EntityClass.afterSave === "function") {
        EntityClass.afterSave(this);
      }
    };

    /////////////////////////////////////////////////////////////////////////////

    EntityClass.prototype.destroy = function () {
      ADB.delete(table, this);
    };
  }
}

class ADBEntityDefinition {
  tableName() {
    throw new Error("must override tableName()");
  }

  definition() {
    return {
      id: DataTypes.SERIAL | Constraints.PRIMARY_KEY,
    };
  }

  decorators() {
    return [ADBEntityDecorator];
  }

  createTable() {
    ADB.createTable(this.tableName(), this.definition());
    return this._createEntityClass();
  }

  _createEntityClass() {
    const table = this.tableName();
    const definition = this.definition();

    let EntityClass = class {};

    for (const decorator of this.decorators()) {
      decorator.decorate(EntityClass, table, definition);
    }

    return EntityClass;
  }
}

exports.ADBEntityDefinition = ADBEntityDefinition;
