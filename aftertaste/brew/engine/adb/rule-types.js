const { isOnConditions } = require("./consequence-types");
const { isNumberValid, parseRandom, readNumber } = require("../utils/random-numbers");

/**
 * What the consequences can require and do with the variables, shared by the worker and the page.
 * Plain data and pure functions: do not require entities here, or they end up in the page bundles.
 *
 * Every consequence has the list `conditions`, or null if there are none: it happens only if they are all true. A condition is
 * a plain object: `{ type: "variable", VariableId, operator, value }`, or `{ type: "thing", ThingId, operator, LocationId }` for
 * where a thing is, and the same with "character" and CharacterId. `{ type: "thing-status", ThingId, operator, StatusId }` is on the
 * current status of a thing, and the same with "character-status" and "location-status": the status is never another one for who
 * inherits the consequence. `{ type: "light", operator }` is on whether the main character can see: see light.js.
 * `{ type: "light-need", operator }` is on whether the location where the owner of the consequence is needs a light, also if there is one. `{ type: "turns", operator, value }`, the same with "chance", and `{ type: "location", operator, LocationId }`, where the main character
 * is, are on the automatic variables: see variable-names.js. `{ type: "random", random, operator, value }` is on a new random
 * number, such as "random(1, 6)". Each `value`, also of a change, can be a random number too: see random-numbers.js. The lists are shared by the steps of undo: replace them, never change them.
 *
 * `conditionTypes` is the table of the conditions. A new kind of condition is a new entry:
 * - `relations`: relation `name` has the `${name}Id` field, which refers to an entity of `type`. It is always required
 * - `operators`: those which `operator` can be, with their names in the builder
 * - `hasValue`: whether it has a `value`, which must be a whole number or a random one
 * - `hasRandom`: whether it has a `random`, which must be a random number
 * - `statusOf`: the type of the entity whose status is in `StatusId`, if it is on a status
 * - `isOnlyReceived`: whether only the consequences with a `GivenVariableId` can have it
 * - `isOnlyTimed`: whether only the consequences with a `moment` can have it
 * - `isByChance`: whether it can become true by itself at any time, so that nothing can happen as soon as it is true
 * - `test(condition, game)`: whether it is true. `game.getValue(variableId)` returns undefined if there is no such variable, and
 *   so do `game.isThingIn(thingId, locationId)` and `game.isCharacterIn(characterId, locationId)` if there is no such entity, and
 *   `game.getStatusId(type, id)`. The others are `game.getTurns()`,
 *   `game.getChance()`, `game.getLocationId()`, `game.getGiven()`, `game.getStatusTurns()`, `game.isDark()`
 *   and `game.isLightNeeded()`, which is undefined if the owner of the consequence is nowhere
 * - `describe(condition)`: for the builder, a list of texts and of entities: `{ type, id }`, shown with their names,
 *   or `{ type: "automatic", name }`
 *
 * `variableOperations` is the table of what a consequence can do to its target, if it is a variable.
 */
/** Only 0 is a multiple of 0 */
const isMultiple = (a, b) => (b === 0 ? a === 0 : a % b === 0);

const COMPARISONS = {
  ">=": (a, b) => a >= b,
  "<=": (a, b) => a <= b,
  ">": (a, b) => a > b,
  "<": (a, b) => a < b,
  "=": (a, b) => a === b,
  "!=": (a, b) => a !== b,
  "multiple-of": isMultiple,
  "not-multiple-of": (a, b) => !isMultiple(a, b),
};

const COMPARISON_LABELS = {
  ">=": "≥ at least",
  "<=": "≤ at most",
  ">": "> more than",
  "<": "< less than",
  "=": "= equal to",
  "!=": "≠ different from",
  "multiple-of": "every",
  "not-multiple-of": "except every",
};

/** Whether a condition is true every so many, or except then: it is read as "every 2 turns", without "if" */
const isFrequency = ({ operator }) => operator === "multiple-of" || operator === "not-multiple-of";

/** A condition on a number, for the builder. `subject` is the part with what the number is */
const describeComparison = (subject, { operator, value }) =>
  isFrequency({ operator })
    ? [`${COMPARISON_LABELS[operator]} ${value} `, subject]
    : [subject, ` ${operator} ${value}`];

/** A condition on the current status of a thing, a character or a location, wherever it is */
const createStatusCondition = (kind, name) => ({
  relations: [
    { name, type: kind },
    { name: "Status", type: `${kind}-status` },
  ],
  operators: { is: "status is", "is-not": "status is not" },
  hasValue: false,
  statusOf: kind,
  test({ [`${name}Id`]: id, operator, StatusId }, { getStatusId }) {
    const current = getStatusId(kind, id);
    return current !== undefined && (current === StatusId) === (operator === "is");
  },
  describe: ({ [`${name}Id`]: id, operator, StatusId }) => [
    { type: kind, id },
    operator === "is" ? " is " : " is not ",
    { type: `${kind}-status`, id: StatusId },
  ],
});

const conditionTypes = Object.freeze({
  variable: {
    relations: [{ name: "Variable", type: "variable" }],
    operators: COMPARISON_LABELS,
    hasValue: true,
    test({ VariableId, operator, value }, { getValue }) {
      const current = getValue(VariableId);
      return current !== undefined && COMPARISONS[operator](current, readNumber(value));
    },
    describe: (condition) => describeComparison({ type: "variable", id: condition.VariableId }, condition),
  },
  turns: {
    relations: [],
    operators: COMPARISON_LABELS,
    hasValue: true,
    test: ({ operator, value }, { getTurns }) => COMPARISONS[operator](getTurns(), readNumber(value)),
    describe: (condition) => describeComparison({ type: "automatic", name: "turns" }, condition),
  },
  chance: {
    relations: [],
    operators: COMPARISON_LABELS,
    hasValue: true,
    isByChance: true,
    test: ({ operator, value }, { getChance }) => COMPARISONS[operator](getChance(), readNumber(value)),
    describe: (condition) => describeComparison({ type: "automatic", name: "chance" }, condition),
  },
  random: {
    relations: [],
    operators: COMPARISON_LABELS,
    hasValue: true,
    hasRandom: true,
    isByChance: true,
    test: ({ random, operator, value }) => COMPARISONS[operator](readNumber(random), readNumber(value)),
    describe: (condition) => describeComparison(condition.random, condition),
  },
  // since when what has the consequence is in its current status: 0 in the turn in which the status begins
  "status-turns": {
    relations: [],
    operators: COMPARISON_LABELS,
    hasValue: true,
    isOnlyTimed: true,
    test: ({ operator, value }, { getStatusTurns }) => COMPARISONS[operator](getStatusTurns(), readNumber(value)),
    describe: (condition) => describeComparison("turns in this status", condition),
  },
  // how much of a variable is received: only the consequences of who receives it can have it
  given: {
    relations: [],
    operators: COMPARISON_LABELS,
    hasValue: true,
    isOnlyReceived: true,
    test: ({ operator, value }, { getGiven }) => COMPARISONS[operator](getGiven(), readNumber(value)),
    describe: (condition) => describeComparison("amount received", condition),
  },
  location: {
    relations: [{ name: "Location", type: "location" }],
    operators: { "=": "= is", "!=": "≠ is not" },
    hasValue: false,
    test: ({ operator, LocationId }, { getLocationId }) => COMPARISONS[operator](getLocationId(), LocationId),
    describe: ({ operator, LocationId }) => [
      { type: "automatic", name: "location" },
      ` ${operator} `,
      { type: "location", id: LocationId },
    ],
  },
  // where the main character is, wherever what has the consequence is
  light: {
    relations: [],
    operators: { "is-dark": "it is dark", "is-lit": "it is lit" },
    hasValue: false,
    test: ({ operator }, { isDark }) => isDark() === (operator === "is-dark"),
    describe: ({ operator }) => [conditionTypes.light.operators[operator]],
  },
  // where what has the consequence is. It ignores the lights, so that who turns on a lamp does not make it false
  "light-need": {
    relations: [],
    operators: { needed: "its location needs a light", "not-needed": "its location does not need a light" },
    hasValue: false,
    test({ operator }, { isLightNeeded }) {
      const isNeeded = isLightNeeded();
      return isNeeded !== undefined && isNeeded === (operator === "needed");
    },
    describe: ({ operator }) => [conditionTypes["light-need"].operators[operator]],
  },
  // the location can also be an inventory or the contents of a thing
  thing: {
    relations: [
      { name: "Thing", type: "thing" },
      { name: "Location", type: "location" },
    ],
    operators: { in: "is in", "not-in": "is not in" },
    hasValue: false,
    test: ({ ThingId, operator, LocationId }, { isThingIn }) => isThingIn(ThingId, LocationId) === (operator === "in"),
    describe: ({ ThingId, operator, LocationId }) => [
      { type: "thing", id: ThingId },
      ` ${conditionTypes.thing.operators[operator]} `,
      { type: "location", id: LocationId },
    ],
  },
  character: {
    relations: [
      { name: "Character", type: "character" },
      { name: "Location", type: "location" },
    ],
    operators: { in: "is in", "not-in": "is not in" },
    hasValue: false,
    test: ({ CharacterId, operator, LocationId }, { isCharacterIn }) =>
      isCharacterIn(CharacterId, LocationId) === (operator === "in"),
    describe: ({ CharacterId, operator, LocationId }) => [
      { type: "character", id: CharacterId },
      ` ${conditionTypes.character.operators[operator]} `,
      { type: "location", id: LocationId },
    ],
  },
  "thing-status": createStatusCondition("thing", "Thing"),
  "character-status": createStatusCondition("character", "Character"),
  "location-status": createStatusCondition("location", "Location"),
});

/** The largest numbers which are still exact */
const limit = (value) => Math.max(Number.MIN_SAFE_INTEGER, Math.min(Number.MAX_SAFE_INTEGER, value));

/** By operator: `label` is for the builder, and `apply` returns the new value */
const variableOperations = Object.freeze({
  "+": { label: "add", apply: (current, value) => limit(current + value) },
  "-": { label: "subtract", apply: (current, value) => limit(current - value) },
  "=": { label: "set to", apply: (current, value) => value },
});

/** Whether a condition is complete. It does not check that what it refers to exists */
function isConditionValid(condition) {
  if (!Object.hasOwn(conditionTypes, condition?.type ?? "")) return false;
  const { relations, operators, hasValue, hasRandom } = conditionTypes[condition.type];
  return (
    Object.hasOwn(operators, condition.operator) &&
    (!hasValue || isNumberValid(condition.value)) &&
    (!hasRandom || parseRandom(condition.random) !== null) &&
    relations.every(({ name }) => Number.isInteger(condition[`${name}Id`]))
  );
}

/** Whether a complete condition can become true by chance, also because its value is a random number */
const isByChance = ({ type, value }) => Boolean(conditionTypes[type].isByChance) || parseRandom(value) !== null;

/**
 * Whether the conditions of a consequence are complete
 * @param {Object[]} conditions
 * @param {string|null} [moment] - If it happens without a command: see MOMENTS of consequence-types.js
 */
const areConditionsValid = (conditions, moment = null) =>
  conditions.every(isConditionValid) &&
  (!isOnConditions(moment) || (conditions.length > 0 && !conditions.some(isByChance)));

/** Whether it is complete what a consequence does to a variable */
const isOperationValid = ({ operator, value }) =>
  Object.hasOwn(variableOperations, operator ?? "") && isNumberValid(value);

/** Throws if a consequence has something which this version cannot execute */
function checkRules(target, row) {
  const conditions = row.conditions ?? [];
  if (!Array.isArray(conditions)) throw new Error("wrong conditions of a consequence");
  for (const condition of conditions) {
    if (condition?.type && !Object.hasOwn(conditionTypes, condition.type)) {
      throw new Error(`"${condition.type}" is not a condition which this version of Aftertaste knows`);
    }
    if (conditionTypes[condition?.type]?.isOnlyReceived && !row.GivenVariableId) {
      throw new Error("only what is received has an amount");
    }
    if (conditionTypes[condition?.type]?.isOnlyTimed && !row.moment) {
      throw new Error("only what happens without a command can depend on the turns in a status");
    }
    if (!isConditionValid(condition)) throw new Error("wrong conditions of a consequence");
  }
  // a negated row has no conditions
  if (!row.negated && !areConditionsValid(conditions, row.moment)) {
    throw new Error("what happens as soon as its conditions are true needs at least one, and none which is random");
  }
  if (target === "variable" && !isOperationValid(row)) throw new Error("wrong change of a variable");
}

/** Whether a consequence has a condition on an entity */
const hasConditionOn = ({ conditions }, type, id) =>
  (conditions ?? []).some((condition) =>
    conditionTypes[condition.type].relations.some(
      (relation) => relation.type === type && condition[`${relation.name}Id`] === id,
    ),
  );

/** Whether a consequence changes a variable, happens when it is received, or has a condition on it */
const usesVariable = (row, id) => row.VariableId === id || row.GivenVariableId === id || hasConditionOn(row, "variable", id);

/** Whether a consequence changes how much of a variable there is in a location */
const changesAmountIn = (row, locationId) => Boolean(row.VariableId) && row.LocationId === locationId;

/** The conditions, with the ids changed by `getId(type, id)` */
const mapReferences = (conditions, getId) =>
  conditions.map((condition) => {
    const relations = conditionTypes[condition.type]?.relations ?? [];
    return {
      ...condition,
      ...Object.fromEntries(relations.map(({ name, type }) => [`${name}Id`, getId(type, condition[`${name}Id`])])),
    };
  });

exports.conditionTypes = conditionTypes;
exports.variableOperations = variableOperations;
exports.isFrequency = isFrequency;
exports.isConditionValid = isConditionValid;
exports.isByChance = isByChance;
exports.areConditionsValid = areConditionsValid;
exports.isOperationValid = isOperationValid;
exports.checkRules = checkRules;
exports.hasConditionOn = hasConditionOn;
exports.usesVariable = usesVariable;
exports.changesAmountIn = changesAmountIn;
exports.mapReferences = mapReferences;
