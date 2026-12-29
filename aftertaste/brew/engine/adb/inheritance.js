/**
 * What the statuses inherit from the "initial" one of the same entity: directions, possibilities, consequences and image.
 * An entry of a status replaces the inherited one with the same key, and if it is `negated` there is none.
 *
 * Shared by the worker and the page, so it works on plain rows. Do not require entities here, or they end up in the page
 * bundles.
 */
const INITIAL_STATUS = "initial";

const isInitial = (status) => status?.label === INITIAL_STATUS;

/**
 * The entries which apply in a status
 * @param {Object[]} own - The rows of the status, also the negated ones
 * @param {Object[]} initial - The rows of the initial status, or an empty list if there is nothing to inherit
 * @param {(row: Object) => any} getKey - What makes a row replace another one
 * @returns {Array<{ row: Object, isInherited: boolean }>}
 */
function resolveInherited(own, initial, getKey) {
  const replaced = new Set(own.map(getKey));
  return [
    ...own.filter(({ negated }) => !negated).map((row) => ({ row, isInherited: false })),
    ...initial
      .filter((row) => !row.negated && !replaced.has(getKey(row)))
      .map((row) => ({ row, isInherited: true })),
  ];
}

/**
 * What an inherited consequence changes if its target is the entity itself: it applies to the status which inherits it.
 * @returns {{ BeforeStatusId: number, AfterStatusId: number|null }}
 */
function retargetThis({ BeforeStatusId, AfterStatusId }, statusId) {
  // the same status before and after means no change, in older files
  return { BeforeStatusId: statusId, AfterStatusId: AfterStatusId === BeforeStatusId ? null : (AfterStatusId ?? null) };
}

exports.INITIAL_STATUS = INITIAL_STATUS;
exports.isInitial = isInitial;
exports.resolveInherited = resolveInherited;
exports.retargetThis = retargetThis;
