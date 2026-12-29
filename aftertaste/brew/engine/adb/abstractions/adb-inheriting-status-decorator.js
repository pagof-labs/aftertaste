const { Word } = require("../entities/word");
const { INITIAL_STATUS, isInitial, resolveInherited } = require("../inheritance");

/**
 * Lets the statuses of an entity find the one from which they inherit
 * @param {string} ownerColumn - e.g. "ThingId"
 */
exports.addInitialStatusGetter = (StatusEntity, ownerColumn) => {
  /** Null for the initial status itself, and if the entity has none */
  StatusEntity.prototype.getInitialStatus = function () {
    if (isInitial(this)) return null;
    const statuses = StatusEntity.findAllByField(ownerColumn, this[ownerColumn]);
    return statuses.find(({ label }) => label === INITIAL_STATUS) ?? null;
  };
};

/**
 * The rows which apply in a status: its own and the inherited ones, without the negated ones
 * @param {Object} Entity - The entity of the rows
 * @param {string} statusColumn - The column with the status, e.g. "FromStatusId"
 * @param {string} keyColumn - The column with the word which makes a row replace the inherited one
 * @param {Object|null} status
 */
exports.findAllEffective = (Entity, statusColumn, keyColumn, status) => {
  if (!status) return [];
  const initial = status.getInitialStatus();
  const getKey = (row) => Word.findById(row[keyColumn])?.CanonicalId ?? row[keyColumn];
  return resolveInherited(
    Entity.findAllByField(statusColumn, status.id),
    initial ? Entity.findAllByField(statusColumn, initial.id) : [],
    getKey,
  ).map(({ row }) => row);
};
