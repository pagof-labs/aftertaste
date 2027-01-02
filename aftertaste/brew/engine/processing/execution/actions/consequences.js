const { changeAmount } = require("../../../adb/amounts");
const { isInside, isThingIn } = require("../../../adb/containers");
const { Character } = require("../../../adb/entities/character");
const { LocationXLocation } = require("../../../adb/entities/location-x-location");
const { Location } = require("../../../adb/entities/location");
const { Thing } = require("../../../adb/entities/thing");
const { Variable } = require("../../../adb/entities/variable");
const { DEFAULT_VERB } = require("../../../adb/exits");
const { retargetThis } = require("../../../adb/inheritance");
const { findNextLocation } = require("../../../adb/movement");
const { conditionTypes, variableOperations } = require("../../../adb/rule-types");
const { isDarkHere, isLightNeededBy } = require("../../../game/darkness");
const story = require("../../../game/story");
const { mainLog, LogLevel } = require("../../../utils/log");
const { chooseIndex, readNumber } = require("../../../utils/random-numbers");
const { fillPlaceholders } = require("../../../utils/variable-names");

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

/** @param {number} turn - In which the new status begins: see `statusTurn` in adb-complement-entity-definition.js */
const changeStatus = (action, entity, turn) => {
  const afterStatus = action.getAfterStatus();
  // what has only a text "changes" the status to the same one
  if (afterStatus == null || afterStatus.id === entity.StatusId) return;
  entity.update({ statusTurn: turn });
  entity.setStatus(afterStatus);
};

const applyConsequenceOnThing = (action, before, turn) => {
  changeStatus(action, before, turn);
  const toLocation = action.getToLocation();
  if (toLocation != null) {
    // the author cannot always foresee it: the container may have been put in this thing during the game
    if (isInside(toLocation.id, before, Thing.findAll())) {
      mainLog(LogLevel.WARNING, `A consequence would put "${before.name}" inside itself: it is not moved`);
    } else {
      before.setLocation(toLocation);
    }
  }
  if (action.afterVisibility != null) {
    before.update({ visible: action.afterVisibility });
  }
};

const applyConsequenceOnLocation = (action, before, turn) => {
  changeStatus(action, before, turn);
};

/** Where the exits of a location lead now. A character cannot use those which require a verb */
const findExits = (locationId) =>
  LocationXLocation.findAllByFromStatus(Location.findById(locationId).getStatus())
    .filter((exit) => exit.ToLocationId && [undefined, DEFAULT_VERB].includes(exit.getVerb()?.getCanonical().text))
    .map(({ ToLocationId }) => ToLocationId);

/** Where a consequence moves a character, or null if it stays where it is */
const findDestination = (action, character) => {
  if (!action.movement) return action.getToLocation();
  const hero = story.getMainCharacter();
  if (character === hero || !character.LocationId) return null;
  return Location.findById(
    findNextLocation(action, character.LocationId, hero.LocationId, findExits, chooseIndex),
  );
};

const applyConsequenceOnCharacter = (action, before, turn) => {
  changeStatus(action, before, turn);
  const toLocation = findDestination(action, before);
  if (toLocation != null) {
    before.setLocation(toLocation);
  }
  if (action.afterVisibility != null) {
    before.update({ visible: action.afterVisibility });
  }
};

const applyConsequenceOnVariable = ({ operator, value, LocationId }, before) => {
  const change = (current) => variableOperations[operator].apply(current, readNumber(value));
  if (LocationId) changeAmount(before, LocationId, change);
  else before.update({ value: change(before.value) });
};

/** Whether a target with statuses is in the right one, or can be in any */
const isInStatus = (action, entity) => action.anyStatus || entity.StatusId == action.BeforeStatusId;

const TARGETS = [
  {
    target: "thing",
    getEntity: (action) => action.getBeforeStatus().getThing(),
    isReady: isInStatus,
    apply: applyConsequenceOnThing,
  },
  {
    target: "location",
    getEntity: (action) => action.getBeforeStatus().getLocation(),
    isReady: isInStatus,
    apply: applyConsequenceOnLocation,
  },
  {
    target: "character",
    getEntity: (action) => action.getBeforeStatus().getCharacter(),
    isReady: isInStatus,
    apply: applyConsequenceOnCharacter,
  },
  {
    target: "variable",
    getEntity: (action) => action.getVariable(),
    isReady: (action, entity) => entity != null,
    apply: applyConsequenceOnVariable,
  },
];

/** Whether there is any consequence, also if it cannot happen because its target has another status */
exports.hasConsequences = (consequences) => TARGETS.some(({ target }) => consequences[target].length > 0);

const WITH_STATUS = { thing: Thing, character: Character, location: Location };

/** What the conditions can read: see rule-types.js */
const game = {
  getValue: (id) => Variable.findById(id)?.value,
  getTurns: () => story.turns,
  getChance: () => story.chance,
  getLocationId: () => story.getMainCharacter().LocationId,
  isDark: isDarkHere,
  isThingIn(id, locationId) {
    const thing = Thing.findById(id);
    return thing ? isThingIn(thing, locationId, Thing.findAll()) : undefined;
  },
  isCharacterIn(id, locationId) {
    const character = Character.findById(id);
    return character ? character.LocationId === locationId : undefined;
  },
  getStatusId: (type, id) => WITH_STATUS[type].findById(id)?.StatusId,
};

/** What has a consequence in its statuses: a thing, a location or a character */
function getOwner(action) {
  const status = action.getComplementStatus ? action.getComplementStatus() : action.getStatus();
  return status.getThing?.() ?? status.getLocation?.() ?? status.getCharacter?.();
}

/**
 * Whether all the conditions of a consequence are true now
 * @param {Object} action
 * @param {number} [given] - How much of a variable is received, if the consequence is about this
 */
const areConditionsTrue = (action, given = 0) => {
  const context = {
    ...game,
    getGiven: () => given,
    getStatusTurns: () => story.turns - (getOwner(action).statusTurn ?? 0),
    isLightNeeded: () => isLightNeededBy(getOwner(action)),
  };
  return (action.conditions ?? []).every((condition) => conditionTypes[condition.type].test(condition, context));
};
exports.areConditionsTrue = areConditionsTrue;

/**
 * Checks the conditions of all the consequences of a command. To be called before anything changes: a consequence which
 * spends the money must not make the conditions of the next ones false
 * @param {Object<string, Object[]>} consequences - By type of the target
 * @param {number} [given] - How much of a variable is received, if the consequences are about this
 * @returns {{ isRefused: boolean, texts: string[], consequences: Object<string, Object[]> }} The consequences without those
 *   whose conditions are false, and in `texts` what the author wrote for these, which is always printed. If nothing else can
 *   happen now the action is refused: then nothing must be applied
 */
exports.planConsequences = (consequences, given = 0) => {
  const allowed = {};
  const texts = [];
  let isStopped = false;
  let isPossible = false;

  for (const { target, getEntity, isReady } of TARGETS) {
    allowed[target] = consequences[target].filter((action) => {
      const isTrue = areConditionsTrue(action, given);
      if (isReady(action, getEntity(action))) {
        if (isTrue) {
          isPossible = true;
        } else {
          isStopped = true;
          if (action.otherwiseText && !texts.includes(action.otherwiseText)) texts.push(action.otherwiseText);
        }
      }
      return isTrue;
    });
  }

  return { isRefused: isStopped && !isPossible, texts, consequences: allowed };
};

/**
 * What the game says by itself about the variables which have changed, if the author wrote a text for this. More changes of the
 * same variable are one
 * @param {Map<Variable, number>} oldValues - The values before the consequences
 * @returns {string[]} The other variables and the random numbers are still to be filled: see fillValues
 */
function describeChanges(oldValues) {
  return [...oldValues].flatMap(([variable, oldValue]) => {
    const { name, words, value, increaseText, decreaseText } = variable;
    const text = value > oldValue ? increaseText : value < oldValue ? decreaseText : null;
    if (!text) return [];
    return [fillPlaceholders(text, [{ name, words, value, change: Math.abs(value - oldValue) }], { keepRandom: true })];
  });
}

/** The player asked for what a command does, and reads all of it */
const observeAll = (action) => () => ({ isSeen: true, texts: action.afterText != null ? [action.afterText] : [] });

/**
 * Applies the consequences whose target is in the right status, or can be in any
 * @param {{ texts: string[], consequences: Object<string, Object[]> }} plan - From planConsequences, if it is not refused
 * @param {Object} [options] - For what happens without a command
 * @param {(action: Object, target: Object) => () => { isSeen: boolean, texts: string[] }} [options.observe] - Called before each
 *   consequence, it returns a function which is called after it: whether the player can know what it does, and what the game prints
 * @param {number} [options.turn] - When the new statuses begin. By default in the turn which the action is taking
 * @returns {{ refresh: boolean, texts: string[], transition: TextGroup|null, transitions: TextGroup[], finale: TextGroup|null }}
 *   refresh is true if the location must be described again, and transition is the last one. The texts of the false conditions are before those of what happens, and
 *   those of the variables which have changed are the last ones
 */
exports.applyConsequences = ({ texts, consequences }, { observe = observeAll, turn = story.turns + 1 } = {}) => {
  const mainCharacter = story.getMainCharacter();
  const locationId = mainCharacter.LocationId;
  const results = { refresh: false, texts: [...texts], transition: null, transitions: [], finale: null };
  const oldValues = new Map();
  const seenVariables = new Set();

  for (const { target, getEntity, isReady, apply } of TARGETS) {
    for (const action of consequences[target]) {
      const before = getEntity(action);
      if (!isReady(action, before)) continue;
      if (target === "variable" && !oldValues.has(before)) oldValues.set(before, before.value);
      const getObserved = observe(action, before);
      apply(action, before, turn);
      const { isSeen, texts: newTexts } = getObserved();
      results.texts.push(...newTexts);
      if (isSeen && target === "variable") seenVariables.add(before);
      const transition = action.getTransition();
      if (transition) results.transitions.push(transition);
      results.transition = transition ?? results.transition;
      results.finale = action.getFinale() ?? results.finale;
      if (target === "location") results.refresh = true;
    }
  }

  results.texts.push(...describeChanges(new Map([...oldValues].filter(([variable]) => seenVariables.has(variable)))));
  if (mainCharacter.LocationId != locationId) results.refresh = true;
  return results;
};
