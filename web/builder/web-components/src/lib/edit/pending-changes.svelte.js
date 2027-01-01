/**
 * Unsaved changes to the directions, images, possibilities and consequences of the statuses of an entity.
 * They are kept in the entity form, because the forms that edit them are destroyed when a status is collapsed.
 */

import { consequenceTypes } from "../../../../../../aftertaste/brew/engine/adb/consequence-types.js";
import { canHaveFeedback } from "../../../../../../aftertaste/brew/engine/adb/exits.js";
import { hasConditionOn, mapReferences, usesVariable } from "../../../../../../aftertaste/brew/engine/adb/rule-types.js";
import { isAutomaticVariable, isSameVariable, isVariableName } from "../../../../../../aftertaste/brew/engine/utils/variable-names.js";
import { INITIAL_STATUS, isInitial, resolveInherited, retargetThis } from "../../../../../../aftertaste/brew/engine/adb/inheritance.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";

/**
 * Context key under which an entity form provides its pending changes to its nested forms
 */
export const PENDING_CHANGES = Symbol("pending-changes");

// Foreign key from a status to its thing / location / character
const OWNER_ID = { thing: "ThingId", location: "LocationId", character: "CharacterId" };

/**
 * How an entry of a status relates to the initial status
 * @typedef {"own" | "overrides" | "inherited" | "negated"} EntryState
 */

/** The type of a consequence, or undefined if it is not complete */
export const getConsequenceType = (owner, isZeroAction, supplement, target, { isReceive = false, isTimed = false } = {}) =>
  consequenceTypes.find(
    (type) =>
      type.owner === owner &&
      type.isZeroAction === isZeroAction &&
      Boolean(type.isReceive) === isReceive &&
      Boolean(type.isTimed) === isTimed &&
      type.supplement === supplement &&
      type.target === target
  )?.type;

const getOwnerColumn = (type) => consequenceTypes.find((definition) => definition.type === type).ownerColumn;

/**
 * Normalizes a consequence, so that rows can be compared.
 * `form` holds the values of the form while the consequence is incomplete. `savedType` is the type it was saved with:
 * each type has its own table, so when the type changes the consequence moves to another one
 */
export const toConsequenceRow = (c) => ({
  key: c.key,
  id: c.id ?? null,
  savedType: c.savedType ?? null,
  type: c.type,
  isZeroAction: c.isZeroAction ?? false,
  // when the owner receives an amount of a variable
  isReceive: c.isReceive ?? false,
  GivenVariableId: c.GivenVariableId ?? null,
  // when it happens without a command, instead of an action
  isTimed: c.isTimed ?? false,
  moment: c.moment ?? null,
  supplement: c.supplement ?? null,
  target: c.target,
  ActionId: c.ActionId ?? null,
  PrepositionId: c.PrepositionId ?? null,
  SupplementStatusId: c.SupplementStatusId ?? null,
  anySupplementStatus: c.anySupplementStatus ?? false,
  BeforeStatusId: c.BeforeStatusId ?? null,
  anyStatus: c.anyStatus ?? false,
  // feedback-only actions "change" the status to the same one. From any status, it is a real change to the initial one
  AfterStatusId:
    c.target !== "location" && !c.anyStatus && c.AfterStatusId === c.BeforeStatusId ? null : (c.AfterStatusId ?? null),
  afterVisibility: c.afterVisibility ?? null,
  ToLocationId: c.ToLocationId ?? null,
  // instead of ToLocationId, for a character who moves by itself: see movement.js in the engine
  movement: c.movement ?? null,
  within: c.within?.length > 0 ? c.within.toSorted((a, b) => a - b) : null,
  // only if the target is a variable
  VariableId: c.VariableId ?? null,
  LocationId: c.LocationId ?? null, // where its amount changes, or null for the value
  operator: c.operator ?? null,
  value: c.value ?? null,
  afterText: c.afterText || "",
  arrivalText: c.arrivalText || "", // only if it moves a character without a command
  TransitionId: c.TransitionId ?? null,
  FinaleId: c.FinaleId ?? null,
  conditions: c.conditions?.length > 0 ? c.conditions : null,
  otherwiseText: (c.conditions?.length > 0 && c.otherwiseText) || "",
  negated: c.negated ?? false,
  form: c.form
});

const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Pending changes to a list of rows that belong to a status
 * @param {Object} config
 * @param {(statusId: number) => Array<{key: any, id: number|null}>} config.getSaved - The saved rows of a status
 * @param {(row: any) => boolean} config.isRowValid
 * @param {(row: any, statusId: number) => Object} config.toSaveOperation - For saveChanges
 * @param {(savedRow: any) => Object} config.toDeleteOperation
 */
function createPendingRows({ getSaved, isRowValid, toSaveOperation, toDeleteOperation }) {
  // All the rows of the statuses whose rows have changed, by status id
  let changed = $state.raw({});

  const set = (statusId, rows) => {
    const { [statusId]: _, ...others } = changed;
    changed = isSame(rows, getSaved(statusId)) ? others : { ...others, [statusId]: rows };
  };

  const getStatusOperations = (statusId, rows) => {
    const saved = getSaved(statusId);
    const operations = saved.filter((savedRow) => !rows.some((row) => row.key === savedRow.key)).map(toDeleteOperation);
    for (const row of rows) {
      const savedRow = saved.find((s) => s.key === row.key);
      if (savedRow && isSame(row, savedRow)) continue;
      operations.push(toSaveOperation(row, statusId));
      // It was moved to another table
      if (savedRow && savedRow.type !== row.type) operations.push(toDeleteOperation(savedRow));
    }
    return operations;
  };

  return {
    get isDirty() {
      return Object.keys(changed).length > 0;
    },
    get isValid() {
      return Object.values(changed).every((rows) => rows.every(isRowValid));
    },
    /** All the rows of the statuses whose rows have changed */
    get changedRows() {
      return Object.values(changed).flat();
    },
    get: (statusId) => changed[statusId] ?? getSaved(statusId),
    set,
    discardStatus(statusId) {
      const { [statusId]: _, ...others } = changed;
      changed = others;
    },
    /** Undoes the changes to the rows that match: they go back to the saved version, if any */
    revertRows(matches) {
      for (const [id, rows] of Object.entries(changed)) {
        const saved = getSaved(Number(id));
        set(
          Number(id),
          rows.flatMap((row) => (matches(row) ? saved.filter((s) => s.key === row.key) : [row]))
        );
      }
    },
    reset() {
      changed = {};
    },
    getOperations: () =>
      Object.entries(changed).flatMap(([statusId, rows]) => getStatusOperations(Number(statusId), rows))
  };
}

/**
 * @param {'thing' | 'location' | 'character'} entityType - The type of the entity being edited
 * @param {() => Object[]} [getStatuses] - The statuses, including those which are not saved yet
 */
export function createPendingChanges(entityType, getStatuses = () => dataMap.get(`${entityType}-status`) || []) {
  // Changed directions, in the order in which the user changed them:
  // { statusId, directionId, locationId, verbId, negated, feedback, isCloned }, where isCloned is true if it was copied from another status
  let directions = $state.raw([]);
  // Locations created from the directions: { id, name }, where id is temporary. Those which no direction uses are ignored
  let newLocations = $state.raw([]);
  // Text groups created from the transitions and the finales, as newLocations
  let newTextGroups = $state.raw([]);
  // Words created from the actions, as newLocations: { id, name, type }
  let newWords = $state.raw([]);
  // Variables created from the consequences, as newLocations
  let newVariables = $state.raw([]);
  // Changed images of the location statuses: { statusId, dataUrl }, where dataUrl is null if the image was removed
  let images = $state.raw([]);
  // Statuses deleted by the user, but still saved
  let discardedStatusIds = $state.raw([]);
  let version = $state(0);
  let lastNewKey = 0;
  let lastTemporaryId = 0;

  const createKey = () => `new-${++lastNewKey}`;

  // Only locations have directions: the status of another entity can have the same id as that of a location
  const getSavedDirections = (statusId) =>
    entityType === "location"
      ? (dataMap.get("location-x-location") || []).filter((lxl) => lxl.FromStatusId === statusId)
      : [];

  const getSavedDirection = (statusId, directionId) => {
    const saved = getSavedDirections(statusId).find((lxl) => lxl.DirectionId === directionId);
    return {
      locationId: saved?.ToLocationId ?? null,
      verbId: saved?.VerbId ?? null,
      negated: saved?.negated ?? false,
      feedback: saved?.feedback || ""
    };
  };

  /** The status from which another one inherits, or null */
  const getInitialStatusId = (statusId) => {
    const statuses = getStatuses();
    const status = statuses.find(({ id }) => id === statusId);
    if (!status || isInitial(status)) return null;
    const ownerId = OWNER_ID[entityType];
    return statuses.find((s) => s.label === INITIAL_STATUS && s[ownerId] === status[ownerId])?.id ?? null;
  };

  const toCanonicalId = (wordId) => (dataMap.get("word") || []).find(({ id }) => id === wordId)?.CanonicalId ?? wordId;

  /** Whether the player can fail to go in a direction, and then read its feedback */
  const canDirectionHaveFeedback = (locationId, verbId) =>
    canHaveFeedback(locationId, (dataMap.get("word") || []).find(({ id }) => id === toCanonicalId(verbId))?.text);

  const possibilities = createPendingRows({
    getSaved: (statusId) =>
      (dataMap.get(`${entityType}-status-possibility`) || [])
        .filter((p) => p.StatusId === statusId)
        .map((p) => ({
          key: p.id,
          id: p.id,
          ActionId: p.ActionId ?? null,
          possible: p.possible ?? false,
          important: p.important ?? false,
          feedback: p.feedback || "",
          negated: p.negated ?? false
        })),
    isRowValid: (row) => Boolean(row.ActionId),
    toSaveOperation: ({ key, feedback, ...data }, statusId) => ({
      action: "save",
      type: `${entityType}-status-possibility`,
      data: { ...data, StatusId: statusId, feedback: feedback || null }
    }),
    toDeleteOperation: ({ id }) => ({ action: "delete", type: `${entityType}-status-possibility`, id })
  });

  const consequences = createPendingRows({
    getSaved: (statusId) =>
      consequenceTypes
        .filter(({ owner }) => owner === entityType)
        .flatMap(({ type, ownerColumn, isZeroAction, isReceive, isTimed, supplement, target }) =>
          (dataMap.get(type) || [])
            .filter((c) => c[ownerColumn] === statusId)
            .map((c) =>
              toConsequenceRow({
                ...c,
                key: `${type}-${c.id}`,
                savedType: type,
                type,
                isZeroAction,
                isReceive,
                isTimed,
                supplement,
                target
              })
            )
        ),
    isRowValid: (row) => !row.form,
    toSaveOperation: ({ key, savedType, type, isZeroAction, isReceive, isTimed, supplement, target, form, afterText, arrivalText, otherwiseText, ...data }, statusId) => ({
      action: "save",
      type,
      data: {
        ...data,
        id: type === savedType ? data.id : null,
        [getOwnerColumn(type)]: statusId,
        afterText: afterText || null,
        arrivalText: arrivalText || null,
        otherwiseText: otherwiseText || null
      }
    }),
    toDeleteOperation: ({ savedType, id }) => ({ action: "delete", type: savedType, id })
  });

  const usedNewLocations = $derived(newLocations.filter(({ id }) => directions.some((d) => d.locationId === id)));

  const usedNewTextGroups = $derived.by(() => {
    if (newTextGroups.length === 0) return newTextGroups;
    const users = [...getStatuses(), ...consequences.changedRows];
    return newTextGroups.filter(({ id }) => users.some((row) => row.TransitionId === id || row.FinaleId === id));
  });

  const usedNewWords = $derived.by(() => {
    if (newWords.length === 0) return newWords;
    const users = [...possibilities.changedRows, ...consequences.changedRows];
    return newWords.filter(({ id }) => users.some((row) => row.ActionId === id));
  });

  /** What is wrong with the text of a new word, or an empty string: the texts are unique, as in the form of a word */
  const getWordError = (id) => {
    const word = newWords.find((other) => other.id === id);
    if (!word) return "";
    const isSameText = (text) => text?.trim().toLowerCase() === word.name.toLowerCase();
    const isUsed =
      (dataMap.get("word") || []).some(({ text }) => isSameText(text)) ||
      usedNewWords.some((other) => other.id !== id && isSameText(other.name));
    return isUsed ? "A word with this text already exists" : "";
  };

  const usedNewVariables = $derived.by(() => {
    if (newVariables.length === 0) return newVariables;
    return newVariables.filter(({ id }) => consequences.changedRows.some((row) => usesVariable(row, id)));
  });

  /** What is wrong with the name of a new variable, or an empty string */
  const getVariableError = (id) => {
    const variable = newVariables.find((other) => other.id === id);
    if (!variable) return "";
    if (!isVariableName(variable.name)) return "Only letters, digits and _";
    if (isAutomaticVariable(variable.name)) return "This is an automatic variable: choose another name";
    const others = [...(dataMap.get("variable") || []), ...usedNewVariables.filter((other) => other.id !== id)];
    return others.some(({ name }) => isSameVariable(name, variable.name)) ? "A variable with this name already exists" : "";
  };

  const isDirty = $derived(
    directions.length > 0 || images.length > 0 || possibilities.isDirty || consequences.isDirty
  );
  const isValid = $derived(
    directions.every((d) => d.locationId || !d.verbId) &&
      possibilities.isValid &&
      consequences.isValid &&
      usedNewWords.every(({ id }) => !getWordError(id)) &&
      usedNewVariables.every(({ id }) => !getVariableError(id))
  );

  const withoutDirection = (statusId, directionId) =>
    directions.filter((d) => d.statusId !== statusId || d.directionId !== directionId);

  const getOwnDirection = (statusId, directionId) =>
    directions.find((d) => d.statusId === statusId && d.directionId === directionId) ??
    getSavedDirection(statusId, directionId);

  const isDirectionSet = ({ locationId, verbId, negated, feedback }) => Boolean(locationId || verbId || negated || feedback);

  /**
   * Where a direction leads from a status, and what it inherits, which is there also if it is not used
   * @returns {{ locationId: number|null, verbId: number|null, feedback: string, state: EntryState,
   *   inherited: { locationId: number|null, verbId: number|null, feedback: string }|null }} What is inherited has no location
   *   if the initial status has only a feedback
   */
  const resolveDirection = (getOwn, statusId, directionId) => {
    const own = getOwn(statusId, directionId);
    const initialId = getInitialStatusId(statusId);
    const initial = initialId === null ? null : getOwn(initialId, directionId);
    const inherited =
      initial?.locationId || initial?.feedback
        ? { locationId: initial.locationId, verbId: initial.verbId, feedback: initial.feedback }
        : null;
    if (!isDirectionSet(own) && inherited) return { ...inherited, state: "inherited", inherited };
    const state = own.negated ? "negated" : inherited ? "overrides" : "own";
    return { locationId: own.locationId, verbId: own.verbId, feedback: own.feedback, state, inherited };
  };
  const getDirection = (statusId, directionId) => resolveDirection(getOwnDirection, statusId, directionId);

  const getPossibilityKey = (row) => toCanonicalId(row.ActionId);
  const createConsequenceKey = (c, supplementKey) =>
    [
      toCanonicalId(c.ActionId),
      toCanonicalId(c.PrepositionId),
      c.supplement,
      supplementKey,
      c.GivenVariableId,
      c.moment
    ].join("|");
  /** The key of the same action with the supplement in any status, or its own key if it has no supplement */
  const getGeneralKey = (c) => {
    if (!c.supplement) return createConsequenceKey(c, null);
    const statuses = c.supplement === entityType ? getStatuses() : dataMap.get(`${c.supplement}-status`) || [];
    const status = statuses.find(({ id }) => id === c.SupplementStatusId);
    return createConsequenceKey(c, `any of ${c.supplement === "thing" ? status?.ThingId : status?.CharacterId}`);
  };
  const getConsequenceKey = (c) =>
    c.supplement && !c.anySupplementStatus ? createConsequenceKey(c, c.SupplementStatusId) : getGeneralKey(c);

  /** The new status of a consequence on "this" which does not change it: that of a location is required */
  const getUnchangedStatusId = (statusId) => (entityType === "location" ? statusId : null);

  /** What the initial status gives to another one, without what is incomplete, before the other one replaces it */
  const getInitialPossibilities = (statusId) => {
    const initialId = getInitialStatusId(statusId);
    return initialId === null ? [] : possibilities.get(initialId).filter(({ ActionId }) => ActionId);
  };
  const getInitialConsequences = (statusId) => {
    const initialId = getInitialStatusId(statusId);
    if (initialId === null) return [];
    return consequences
      .get(initialId)
      .filter((c) => !c.form)
      .map((c) => {
        if (c.target !== entityType || c.BeforeStatusId !== initialId || c.anyStatus) return c;
        const retargeted = retargetThis(c, statusId);
        return { ...c, ...retargeted, AfterStatusId: retargeted.AfterStatusId ?? getUnchangedStatusId(statusId) };
      });
  };

  /**
   * The entries of a status, with the inherited ones. A negated one has the row which it negates, if that is still there
   * @param {(row: Object) => any} [getWiderKey] - The key of the rows which also replace an inherited one, besides those with its key
   * @returns {Array<{ row: Object, state: EntryState }>}
   */
  const getEntries = (own, initial, getKey, getWiderKey = getKey) => {
    const initialByKey = new Map(initial.map((row) => [getKey(row), row]));
    const replaceableKeys = new Set(initial.flatMap((row) => [getKey(row), getWiderKey(row)]));
    const getState = (row) => (replaceableKeys.has(getKey(row)) ? "overrides" : "own");
    const ownKeys = new Set(own.map(getKey));
    const inheritable = initial.filter((row) => !ownKeys.has(getWiderKey(row)));
    return [
      ...resolveInherited(own, inheritable, getKey).map(({ row, isInherited }) => ({
        row,
        state: isInherited ? "inherited" : getState(row)
      })),
      ...own.filter(({ negated }) => negated).map((row) => ({ row: initialByKey.get(getKey(row)) ?? row, state: "negated" }))
    ];
  };

  const refersToStatus = (c, statusId) =>
    (c.supplement === entityType && c.SupplementStatusId === statusId) ||
    (c.target === entityType && (c.BeforeStatusId === statusId || c.AfterStatusId === statusId)) ||
    hasConditionOn(c, `${entityType}-status`, statusId);

  const cloneConsequence = (c, fromId, toId) => {
    const toClone = (type, id) => (type === entityType && Number(id) === fromId ? toId : id);
    const cloneConditions = (conditions) =>
      conditions && mapReferences(conditions, (type, id) => (type === `${entityType}-status` && id === fromId ? toId : id));
    const clone = {
      ...c,
      conditions: cloneConditions(c.conditions),
      key: createKey(),
      id: null,
      savedType: null,
      // with anySupplementStatus and anyStatus they only say what the supplement and the target are
      SupplementStatusId: c.anySupplementStatus ? c.SupplementStatusId : toClone(c.supplement, c.SupplementStatusId),
      BeforeStatusId: c.anyStatus ? c.BeforeStatusId : toClone(c.target, c.BeforeStatusId),
      // a location which does not change has the same status before and after
      AfterStatusId: !c.anyStatus && c.AfterStatusId === c.BeforeStatusId ? toClone(c.target, c.AfterStatusId) : c.AfterStatusId
    };
    if (c.form) {
      clone.form = {
        ...c.form,
        conditions: cloneConditions(c.form.conditions),
        SupplementStatusId: String(toClone(c.form.supplementType, c.form.SupplementStatusId)),
        BeforeStatusId: String(toClone(c.form.targetType, c.form.BeforeStatusId))
      };
    }
    return clone;
  };

  const reset = () => {
    directions = [];
    newLocations = [];
    newTextGroups = [];
    newWords = [];
    newVariables = [];
    images = [];
    possibilities.reset();
    consequences.reset();
    discardedStatusIds = [];
  };

  return {
    get isDirty() {
      return isDirty;
    },
    /** False if a direction has no location, a possibility has no action, a consequence is incomplete, or a new word or variable is wrong */
    get isValid() {
      return isValid;
    },
    /** Changes after each save, and when a status is deleted: the nested forms close, and read the images again */
    get version() {
      return version;
    },

    getInitialStatusId,

    getDirection,
    /** As getDirection, without the unsaved changes */
    getSavedDirection: (statusId, directionId) => resolveDirection(getSavedDirection, statusId, directionId),
    isDirectionChanged: (statusId, directionId) =>
      directions.some((d) => d.statusId === statusId && d.directionId === directionId),
    canDirectionHaveFeedback,
    /** Without a location, a verb and a feedback, and if it is not negated, the direction is the inherited one */
    setDirection(statusId, directionId, locationId, verbId, negated = false, feedback = "") {
      if (!canDirectionHaveFeedback(locationId, verbId)) feedback = "";
      const others = withoutDirection(statusId, directionId);
      directions = isSame({ locationId, verbId, negated, feedback }, getSavedDirection(statusId, directionId))
        ? others
        : [...others, { statusId, directionId, locationId, verbId, negated, feedback }];
    },

    /** The locations which will be created when the form is saved, because a direction uses them: { id, name } */
    get newLocations() {
      return usedNewLocations;
    },
    /** Creates a location for a direction, and returns its temporary id */
    createLocation(name) {
      const id = --lastTemporaryId;
      newLocations = [...newLocations, { id, name }];
      return id;
    },
    renameLocation(id, name) {
      newLocations = newLocations.map((location) => (location.id === id ? { id, name } : location));
    },

    /** The text groups which will be created when the form is saved, because a transition or a finale uses them: { id, name } */
    get newTextGroups() {
      return usedNewTextGroups;
    },
    /** Creates a text group for a transition or a finale, and returns its temporary id */
    createTextGroup(name) {
      const id = --lastTemporaryId;
      newTextGroups = [...newTextGroups, { id, name }];
      return id;
    },
    renameTextGroup(id, name) {
      newTextGroups = newTextGroups.map((group) => (group.id === id ? { id, name } : group));
    },

    /** The words which will be created when the form is saved, because an action uses them: { id, name, type } */
    get newWords() {
      return usedNewWords;
    },
    /** Creates a word for an action, and returns its temporary id */
    createWord(name, type) {
      const id = --lastTemporaryId;
      newWords = [...newWords, { id, name, type }];
      return id;
    },
    renameWord(id, name) {
      newWords = newWords.map((word) => (word.id === id ? { ...word, name } : word));
    },
    /** A new word with the fields of the saved ones, also if no action uses it yet */
    findNewWord(id) {
      const word = newWords.find((other) => other.id === id);
      return word && { id, text: word.name, type: word.type, CanonicalId: id };
    },
    getWordError,

    /** The variables which will be created when the form is saved, because a consequence uses them: { id, name } */
    get newVariables() {
      return usedNewVariables;
    },
    /** Creates a variable for a consequence, and returns its temporary id */
    createVariable(name) {
      const id = --lastTemporaryId;
      newVariables = [...newVariables, { id, name }];
      return id;
    },
    renameVariable(id, name) {
      newVariables = newVariables.map((variable) => (variable.id === id ? { id, name } : variable));
    },
    getVariableError,

    /** The changed image of a status, or undefined if it has not changed */
    getImage: (statusId) => images.find((i) => i.statusId === statusId),
    setImage(statusId, dataUrl, savedDataUrl) {
      const others = images.filter((i) => i.statusId !== statusId);
      images = dataUrl === savedDataUrl ? others : [...others, { statusId, dataUrl }];
    },

    getPossibilities: possibilities.get,
    setPossibilities: possibilities.set,
    createPossibility() {
      return {
        key: createKey(),
        id: null,
        ActionId: null,
        possible: false,
        important: false,
        feedback: "",
        negated: false
      };
    },
    /** The possibilities of a status and the inherited ones: see getEntries */
    getPossibilityEntries: (statusId) =>
      getEntries(possibilities.get(statusId), getInitialPossibilities(statusId), getPossibilityKey),
    /** Copies an inherited possibility to the status, and returns the copy */
    overridePossibility(statusId, row) {
      const copy = { ...row, key: createKey(), id: null };
      possibilities.set(statusId, [...possibilities.get(statusId), copy]);
      return copy;
    },
    negatePossibility(statusId, { ActionId }) {
      const negation = { ...this.createPossibility(), ActionId, negated: true };
      possibilities.set(statusId, [...possibilities.get(statusId), negation]);
    },
    /** Removes what the status has instead of an inherited possibility */
    restorePossibility(statusId, row) {
      const key = getPossibilityKey(row);
      possibilities.set(
        statusId,
        possibilities.get(statusId).filter((other) => getPossibilityKey(other) !== key)
      );
    },

    getConsequences: consequences.get,
    setConsequences: consequences.set,
    createConsequence: () => toConsequenceRow({ key: createKey() }),
    /**
     * The consequences of a status and the inherited ones, by action. An action is replaced or negated as a whole
     * @returns {Array<{ key: string, state: EntryState, items: Object[] }>}
     */
    getConsequenceGroups(statusId) {
      const initial = getInitialConsequences(statusId);
      const groups = new Map();
      for (const { row, state } of getEntries(consequences.get(statusId), initial, getConsequenceKey, getGeneralKey)) {
        const key = getConsequenceKey(row);
        if (!groups.has(key)) groups.set(key, { key, state, items: [] });
        const group = groups.get(key);
        const negated = state === "negated" ? initial.filter((c) => getConsequenceKey(c) === key) : [];
        group.items.push(...(negated.length > 0 ? negated : [row]));
      }
      return [...groups.values()];
    },
    /** Copies the inherited consequences of an action to the status */
    overrideConsequences(statusId, { items }) {
      const copies = items.map((c) => ({ ...c, key: createKey(), id: null, savedType: null }));
      consequences.set(statusId, [...consequences.get(statusId), ...copies]);
    },
    negateConsequences(statusId, { items: [item] }) {
      const { ActionId, PrepositionId, isZeroAction, isReceive, GivenVariableId, isTimed, moment, supplement } = item;
      const { SupplementStatusId, anySupplementStatus } = item;
      const negation = toConsequenceRow({
        key: createKey(),
        type: getConsequenceType(entityType, isZeroAction, supplement, entityType, { isReceive, isTimed }),
        isZeroAction,
        isReceive,
        isTimed,
        moment,
        GivenVariableId,
        supplement,
        target: entityType,
        ActionId,
        PrepositionId,
        SupplementStatusId,
        anySupplementStatus,
        BeforeStatusId: statusId,
        AfterStatusId: getUnchangedStatusId(statusId),
        negated: true
      });
      consequences.set(statusId, [...consequences.get(statusId), negation]);
    },
    /** Removes what the status has instead of the inherited consequences of an action */
    restoreConsequences(statusId, { key }) {
      consequences.set(
        statusId,
        consequences.get(statusId).filter((c) => getConsequenceKey(c) !== key)
      );
    },

    /** A temporary id for a status that is not saved yet: see isUnsavedStatusId */
    createStatusId: () => --lastTemporaryId,
    /**
     * Copies everything a status has to a new one, including the unsaved changes, but not the image. What it inherits is
     * not copied, because the new one inherits it too
     */
    cloneStatus(fromId, toId) {
      const directionIds = new Set([
        ...getSavedDirections(fromId).map((lxl) => lxl.DirectionId),
        ...directions.filter((d) => d.statusId === fromId).map((d) => d.directionId)
      ]);
      const clonedDirections = [...directionIds].map((directionId) => {
        return { ...getOwnDirection(fromId, directionId), statusId: toId, directionId, isCloned: true };
      });
      directions = [...directions, ...clonedDirections.filter(isDirectionSet)];

      possibilities.set(
        toId,
        possibilities.get(fromId).map((p) => ({ ...p, key: createKey(), id: null }))
      );
      consequences.set(
        toId,
        consequences
          .get(fromId)
          // These will be deleted together with the status they refer to
          .filter((c) => !discardedStatusIds.some((id) => refersToStatus(c, id)))
          .map((c) => cloneConsequence(c, fromId, toId))
      );
    },
    isStatusDiscarded: (statusId) => discardedStatusIds.includes(statusId),
    /** Forgets the changes to a status that was deleted, and those that refer to it */
    discardStatus(statusId) {
      directions = directions.filter((d) => d.statusId !== statusId);
      images = images.filter((i) => i.statusId !== statusId);
      possibilities.discardStatus(statusId);
      consequences.discardStatus(statusId);
      consequences.revertRows((c) => refersToStatus(c, statusId));
      discardedStatusIds = [...discardedStatusIds, statusId];
      version++;
    },
    reset,
    /** To be called when everything was saved */
    commit() {
      reset();
      version++;
    },

    /** The new text groups, words and variables, to save before the statuses and what they have, which refer to their temporary ids */
    getNewEntityOperations: () => [
      ...usedNewTextGroups.map(({ id, name }) => ({ action: "save", type: "text-group", data: { id, name } })),
      ...usedNewWords.map(({ id, name, type }) => ({ action: "save", type: "word", data: { id, text: name, type } })),
      ...usedNewVariables.map(({ id, name }) => ({ action: "save", type: "variable", data: { id, name } }))
    ],
    /**
     * What to save, after the statuses. The new ones are referred to by their temporary ids
     * @param {Object} [options]
     * @param {boolean} [options.withReverse] - Whether to change also the directions which lead back
     * @param {string} [options.folder] - The folder of the new locations
     * @returns {Object[]} The operations for saveChanges
     */
    getOperations: ({ withReverse = false, folder = "" } = {}) => [
      ...usedNewLocations.map(({ id, name }) => ({ action: "save", type: "location", data: { id, name, folder } })),
      ...directions.map(({ isCloned = false, ...direction }) => ({
        action: "set-direction",
        ...direction,
        // The status from which a direction was cloned already has the reverse one: saving it again might overwrite
        // another direction of the target location. A new location has no other directions
        withReverse: withReverse && (!isCloned || direction.locationId < 0)
      })),
      ...possibilities.getOperations(),
      ...consequences.getOperations(),
      ...images.map(({ statusId, dataUrl }) => ({ action: "set-image", statusId, dataUrl }))
    ]
  };
}
