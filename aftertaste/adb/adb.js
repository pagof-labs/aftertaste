const { mainLog, LogLevel } = require("../brew/engine/utils/log");

const DataTypes = Object.freeze({
  ANY: 1,
  BOOLEAN: 2,
  INTEGER: 3,
  SERIAL: 4,
  STRING: 5,
  TEXT: 6,
  //
  MASK: 0x0f,
});

const Constraints = Object.freeze({
  PRIMARY_KEY: 0x10 * 1,
  FOREIGN_KEY: 0x10 * 2,
  UNIQUE: 0x10 * 3,
  //
  MASK: 0xf0,
});

const ADB_ID = "id";

class ADB {
  static _d = {
    tables: {},
  };

  // The indexed columns besides the id, by table. They are declared in the code, while _d can come from a file
  static _foreignKeys = {};
  static _definitions = {};

  /////////////////////////////////////////////////////////////////////////////
  // public methods ///////////////////////////////////////////////////////////
  /////////////////////////////////////////////////////////////////////////////

  // methods for tables ///////////////////////////////////////////////////////

  static createTable(table, definition) {
    this._definitions[table] = definition;
    this._initTable(table, definition);
    for (const column in definition) {
      const columnDefinition = definition[column];
      if ((columnDefinition & DataTypes.MASK) === DataTypes.SERIAL) {
        this._setVal(table, column, 0);
        this.initBy(table, column);
      }
    }
  }

  static initBy(table, column) {
    if (!this._dt(table)) {
      this._d.tables[table] = {};
    }
    if (!this._dt(table).by) {
      this._dt(table).by = {};
    }
    this._dt(table).by[column] = {};
    if (column != ADB_ID) {
      if (!this._foreignKeys[table]) {
        this._foreignKeys[table] = [];
      }
      this._foreignKeys[table].push(column);
    }
  }

  // methods for indexes //////////////////////////////////////////////////////
  // by[ADB_ID] has the rows by id, by[<foreign key>] the lists of the ids of the rows by value

  static isForeignKey(table, column) {
    return this._foreignKeys[table]?.includes(column) ?? false;
  }

  /** The only way to change a foreign key of a row, because it keeps the index up to date */
  static setForeignKey(table, column, row, value) {
    if (row[column] !== value) {
      this._removeFromIndex(table, column, row);
      row[column] = value;
    }
    this._addToIndex(table, column, row);
  }

  /** Computes the indexes of the foreign keys again from the rows: the ones in a file may be wrong */
  static rebuildIndexes() {
    for (const table in this._d.tables) {
      const rows = this._dt(table).by?.[ADB_ID];
      if (!rows) continue;
      this._dt(table).by = { [ADB_ID]: rows };
      for (const column of this._foreignKeys[table] ?? []) {
        this._dt(table).by[column] = {};
        for (const row of Object.values(rows)) {
          this._addToIndex(table, column, row);
        }
      }
    }
  }

  static _addToIndex(table, column, row) {
    const value = row[column];
    if (value === null || value === undefined) return;
    const index = this._dt(table).by[column];
    if (!index[value]) {
      index[value] = [];
    }
    if (!index[value].includes(row.id)) {
      index[value].push(row.id);
    }
  }

  static _removeFromIndex(table, column, row) {
    const index = this._dt(table).by[column];
    const ids = index[row[column]];
    if (!ids) return;
    const others = ids.filter((id) => id !== row.id);
    if (others.length > 0) {
      index[row[column]] = others;
    } else {
      delete index[row[column]];
    }
  }

  static getBy(table, column, uniqueValue) {
    const by = this._dt(table).by[column][uniqueValue];
    if (by) {
      if (column == ADB_ID) {
        return by;
      } else {
        if (by.length == 1) {
          return this.findById(table, by[0]);
        }
        throw new Error(`Multiple results found in getBy(${table}, ${column}=${uniqueValue})`);
      }
    }
    return null;
  }

  static getAllBy(table, column, uniqueValue) {
    const ids = this._dt(table).by[column][uniqueValue];
    if (ids) {
      return ids.map((id) => this.findById(table, id));
    }
    return [];
  }

  /** Data with all the tables declared in the code, without rows */
  static createEmptyData() {
    const tables = {};
    for (const table in this._definitions) {
      const definition = this._definitions[table];
      const by = { [ADB_ID]: {} };
      for (const column of this._foreignKeys[table] ?? []) by[column] = {};
      const sequences = {};
      for (const column in definition) {
        if ((definition[column] & DataTypes.MASK) === DataTypes.SERIAL) sequences[column] = 0;
      }
      tables[table] = { definition, sequences, by };
    }
    return { tables };
  }

  /** Adds the tables which did not exist yet when a file was saved */
  static addMissingTables() {
    this._d.tables = { ...this.createEmptyData().tables, ...this._d.tables };
  }

  static truncateTable(table) {
    this._truncateTable(table);
  }

  // methods for rows /////////////////////////////////////////////////////////

  static insert(table, row) {
    for (const column in this._dt(table).sequences) {
      row[column] = this._nextVal(table, column);
    }
    this._dt(table).by[ADB_ID][row.id] = row;
    for (const column of this._foreignKeys[table] ?? []) {
      this._addToIndex(table, column, row);
    }
  }

  static update(table, row, data) {
    for (const column in data) {
      if (this.isForeignKey(table, column)) {
        this.setForeignKey(table, column, row, data[column]);
      } else {
        row[column] = data[column];
      }
    }
  }

  static delete(table, row) {
    for (const column of this._foreignKeys[table] ?? []) {
      this._removeFromIndex(table, column, row);
    }
    delete this._dt(table).by[ADB_ID][row.id];
  }

  // methods for queries //////////////////////////////////////////////

  static findById(table, id) {
    var row = this._dt(table).by[ADB_ID][id];
    if (!row) {
      return null;
    }
    return row;
  }

  static findByField(table, field, uniqueValue) {
    const rows = this.findAllByField(table, field, uniqueValue);
    if (rows.length == 0) return null;
    if (rows.length == 1) {
      return rows[0];
    }
    throw new Error(`Multiple results found in findByField(${table}, ${field}=${uniqueValue})`);
  }

  static findAllByField(table, field, value) {
    if (field == ADB_ID) {
      const row = this.findById(table, value);
      return row ? [row] : [];
    }
    if (this.isForeignKey(table, field)) {
      return this.getAllBy(table, field, value);
    }
    return Object.values(this._dt(table).by[ADB_ID]).filter((item) => item[field] === value);
  }

  static findByWhere(table, where) {
    var rows = this.findAllByWhere(table, where);
    if (rows.length == 0) return null;
    if (rows.length == 1) {
      return rows[0];
    }
    throw new Error(`Multiple results found in findByWhere(${table}, ${JSON.stringify(where)})`);
  }

  static findAllByWhere(table, where) {
    return Object.values(this._dt(table).by[ADB_ID]).filter((item) => {
      for (let field in where) {
        if (item[field] !== where[field]) {
          return false;
        }
      }
      return true;
    });
  }

  static findByPredicate(table, predicate) {
    var rows = this.findAllByPredicate(table, predicate);
    if (rows.length == 0) return null;
    if (rows.length == 1) {
      return rows[0];
    }
    throw new Error(`Multiple results found in findByPredicate(${table})`);
  }

  static findAllByPredicate(table, predicate) {
    return Object.values(this._dt(table).by[ADB_ID]).filter(predicate);
  }

  static findAll(table) {
    return Object.values(this._dt(table).by[ADB_ID]);
  }

  // methods for dump / restore ///////////////////////////////////////////////

  static dump() {
    return this._d;
  }

  /** A copy of all the rows, to undo what follows with restoreSnapshot */
  static createSnapshot() {
    const snapshot = {};
    for (const table in this._d.tables) {
      const { by, sequences } = this._dt(table);
      const { [ADB_ID]: rows, ...indexes } = by;
      snapshot[table] = {
        rows: Object.values(rows).map((row) => [row, { ...row }]),
        indexes: structuredClone(indexes),
        sequences: { ...sequences },
      };
    }
    return snapshot;
  }

  /** Can be used only once. The rows are the same objects as before */
  static restoreSnapshot(snapshot) {
    for (const table in snapshot) {
      const { rows, indexes, sequences } = snapshot[table];
      const byId = {};
      for (const [row, values] of rows) {
        for (const column of Object.keys(row)) if (!Object.hasOwn(values, column)) delete row[column];
        byId[values.id] = Object.assign(row, values);
      }
      this._dt(table).by = { [ADB_ID]: byId, ...indexes };
      this._dt(table).sequences = sequences;
    }
  }

  /**
   * The rows which are different after a snapshot, which can still be restored: `{ table, row, before, after }`. The last two
   * are copies of the values, or null if the row did not exist
   */
  static diffSnapshot(snapshot) {
    const isSame = (a, b) => a === b || (typeof a === "object" && JSON.stringify(a) === JSON.stringify(b));
    const isSameRow = (a, b) =>
      Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((column) => isSame(a[column], b[column]));
    const diff = [];
    for (const table in snapshot) {
      const current = this._dt(table).by[ADB_ID];
      const ids = new Set();
      for (const [row, before] of snapshot[table].rows) {
        ids.add(before.id);
        const after = current[before.id] ? { ...current[before.id] } : null;
        if (!after || !isSameRow(before, after)) diff.push({ table, row: current[before.id] ?? row, before, after });
      }
      for (const row of Object.values(current)) {
        if (!ids.has(row.id)) diff.push({ table, row, before: null, after: { ...row } });
      }
    }
    return diff;
  }

  /**
   * Brings the rows of a diff to one of its sides, "before" or "after". The rows must be as on the other side. The sequences
   * do not go back, so an id is never used by two rows
   */
  static applyDiff(diff, side) {
    for (const item of diff) {
      const { table, row } = item;
      const values = item[side];
      const rows = this._dt(table).by[ADB_ID];
      if (!values) {
        delete rows[row.id];
        continue;
      }
      for (const column of Object.keys(row)) if (!Object.hasOwn(values, column)) delete row[column];
      rows[values.id] = Object.assign(row, values);
    }
    this.rebuildIndexes();
  }

  /////////////////////////////////////////////////////////////////////////////
  // private methods //////////////////////////////////////////////////////////
  /////////////////////////////////////////////////////////////////////////////

  // private methods for tables ///////////////////////////////////////////////

  static _initTable(table, definition) {
    this._d.tables[table] = {};
    this._dt(table).definition = definition;
    this._dt(table).sequences = {};
  }

  static _dt(table) {
    return this._d.tables[table];
  }

  static _truncateTable(table) {
    for (const byKey in this._dt(table).by) {
      this._dt(table).by[byKey] = {};
    }
    // Reset all sequences to 0
    if (this._dt(table).sequences) {
      for (const column in this._dt(table).sequences) {
        this._setVal(table, column, 0);
      }
    }
  }

  // private methods for sequences ////////////////////////////////////////////

  static _currVal(table, column) {
    return this._dt(table).sequences[column];
  }

  static _nextVal(table, column) {
    return ++this._dt(table).sequences[column];
  }

  static _setVal(table, column, val) {
    this._dt(table).sequences[column] = val;
  }

  /////////////////////////////////////////////////////////////////////////////
}

exports.DataTypes = DataTypes;
exports.Constraints = Constraints;
exports.ADB = ADB;
exports.ADB_ID = ADB_ID;
