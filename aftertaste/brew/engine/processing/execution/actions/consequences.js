const { retargetThis } = require("../../../adb/inheritance");
const story = require("../../../game/story");

/**
 * The consequences of an action which an entity has: those of its current status or, if it has none for this action, those
 * which it inherits from the initial one.
 * @param {Thing|Location|Character} owner - The complement or, for a 0-action, what gives the action to the main character
 * @param {(status: Object) => Object<string, Object[]>} findRows - The rows of a status, by type of the target
 * @returns {Object<string, Object[]>} by type of the target
 */
exports.findConsequences = (owner, findRows) => {
  const status = owner.getStatus();
  const mapRows = (rows, change) =>
    Object.fromEntries(Object.entries(rows).map(([target, targetRows]) => [target, change(targetRows)]));
  const withoutNegated = (rows) => rows.filter(({ negated }) => !negated);

  const own = findRows(status);
  const initial = Object.values(own).some((rows) => rows.length > 0) ? null : status.getInitialStatus();
  if (!initial) return mapRows(own, withoutNegated);

  // only the statuses of the owner: those of another kind of entity can have the same id
  const thisTarget = owner.constructor.name.toLowerCase();
  // a copy with the same methods, because the consequence of the initial status must not change
  const retarget = (row) =>
    row.BeforeStatusId === initial.id && !row.anyStatus
      ? Object.assign(Object.create(Object.getPrototypeOf(row)), row, retargetThis(row, status.id))
      : row;
  const inherited = mapRows(findRows(initial), withoutNegated);
  return { ...inherited, [thisTarget]: inherited[thisTarget].map(retarget) };
};

const applyConsequenceOnThing = (action, before) => {
  const afterStatus = action.getAfterStatus();
  if (afterStatus != null) {
    before.setStatus(afterStatus);
  }
  const toLocation = action.getToLocation();
  if (toLocation != null) {
    before.setLocation(toLocation);
  }
  if (action.afterVisibility != null) {
    before.update({ visible: action.afterVisibility });
  }
};

const applyConsequenceOnLocation = (action, before) => {
  const afterStatus = action.getAfterStatus();
  if (afterStatus != null) {
    before.setStatus(afterStatus);
  }
};

const applyConsequenceOnCharacter = (action, before) => {
  const afterStatus = action.getAfterStatus();
  if (afterStatus != null) {
    before.setStatus(afterStatus);
  }
  const toLocation = action.getToLocation();
  if (toLocation != null) {
    before.setLocation(toLocation);
  }
  if (action.afterVisibility != null) {
    before.update({ visible: action.afterVisibility });
  }
};

const TARGETS = [
  { target: "thing", getEntity: (status) => status.getThing(), apply: applyConsequenceOnThing },
  { target: "location", getEntity: (status) => status.getLocation(), apply: applyConsequenceOnLocation },
  { target: "character", getEntity: (status) => status.getCharacter(), apply: applyConsequenceOnCharacter },
];

/** Whether there is any consequence, also if it cannot happen because its target has another status */
exports.hasConsequences = (consequences) => TARGETS.some(({ target }) => consequences[target].length > 0);

/**
 * Applies the consequences whose target is in the right status, or can be in any
 * @param {Object<string, Object[]>} consequences - By type of the target
 * @returns {{ refresh: boolean, texts: string[], transition: TextGroup|null, finale: TextGroup|null }} refresh is true if
 *   the location must be described again
 */
exports.applyConsequences = (consequences) => {
  const mainCharacter = story.getMainCharacter();
  const locationId = mainCharacter.LocationId;
  const results = { refresh: false, texts: [], transition: null, finale: null };

  for (const { target, getEntity, apply } of TARGETS) {
    for (const action of consequences[target]) {
      const before = getEntity(action.getBeforeStatus());
      if (!action.anyStatus && before.StatusId != action.BeforeStatusId) continue;
      apply(action, before);
      if (action.afterText != null) results.texts.push(action.afterText);
      results.transition = action.getTransition() ?? results.transition;
      results.finale = action.getFinale() ?? results.finale;
      if (target === "location") results.refresh = true;
    }
  }

  if (mainCharacter.LocationId != locationId) results.refresh = true;
  return results;
};
