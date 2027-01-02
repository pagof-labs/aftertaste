<script>
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { getContext } from "svelte";
import { getAutomaticVariables } from "../../../../core/automatic-variables.js";
import EntityButton from '../EntityButton.svelte';
import ReadOnlyWhileLive from '../ReadOnlyWhileLive.svelte';
import ActionSelect from './ActionSelect.svelte';
import ConditionList from './ConditionList.svelte';
import LocationListField from './LocationListField.svelte';
import InheritanceBadge from './InheritanceBadge.svelte';
import { isMainCharacter } from '../utils.js';
import { isUnsavedStatusId } from './form-utils.js';
import { MOMENTS, RECEIVE_VERBS, isOnConditions } from "../../../../../../aftertaste/brew/engine/adb/consequence-types.js";
import { getHiddenLocationIds, isInside } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
import { isInitial } from "../../../../../../aftertaste/brew/engine/adb/inheritance.js";
import { MOVEMENTS } from "../../../../../../aftertaste/brew/engine/adb/movement.js";
import TextGroupSelect from './TextGroupSelect.svelte';
import VariableFields from './VariableFields.svelte';
import VariableName from '../VariableName.svelte';
import { areConditionsValid, conditionTypes, isFrequency, isOperationValid, variableOperations } from "../../../../../../aftertaste/brew/engine/adb/rule-types.js";
import { PENDING_CHANGES, getConsequenceType, toConsequenceRow } from './pending-changes.svelte.js';

let {
  status = null,
  statusId = null,
  words = [],
  entityType = 'thing', // 'thing' | 'location' | 'character'
  openEntity = (type, entity) => {} // opens another entity in place of the one with this status
} = $props();

// Provided by the entity form that contains the status, which saves the changes
const pendingChanges = getContext(PENDING_CHANGES);

const ACTORS = ['thing', 'character'];
const TARGETS = ['thing', 'location', 'character', 'variable'];
const OPERATION_LABELS = Object.fromEntries(Object.entries(variableOperations).map(([key, { label }]) => [key, label]));
const THIS = 'this';
const ANY_STATUS = 'any';
const RECEIVE = 'receive'; // in the list of the actions, instead of a word

// Verbs used alone have no complement: they are those of what surrounds the main character
const ZERO_ACTION_NOTES = {
  thing: 'while having this in the inventory',
  location: 'while being here',
  character: 'if this is the main character'
};

// What is instead of the verb in a consequence which happens without a command
const MOMENT_LABELS = { turn: 'a turn passes', change: 'as soon as' };
const MOMENT_NOTES = {
  thing: 'wherever this thing is',
  location: 'while the main character is here',
  character: 'wherever this character is'
};
const getMomentNote = (moment) =>
  isOnConditions(moment) ? `these conditions become true, ${MOMENT_NOTES[entityType]}` : MOMENT_NOTES[entityType];

/** What comes before the action. "As soon as" needs nothing */
const getActionPrefix = (moment) => (isOnConditions(moment) ? '' : moment ? 'When' : 'When the player does');

// Instead of a location where the character moves
const MOVEMENT_LABELS = { wander: 'Wanders through the exits', follow: 'Follows the main character' };

// Foreign key from a status to its thing / location / character
const OWNER_ID = { thing: 'ThingId', location: 'LocationId', character: 'CharacterId' };

const emptyForm = () => ({
  ActionId: '',
  isReceive: false,
  GivenVariableId: '',
  moment: '',
  PrepositionId: '',
  supplementType: '',
  supplementId: '',
  SupplementStatusId: '',
  targetType: '',
  targetId: '',
  BeforeStatusId: '',
  AfterStatusId: '',
  visibility: '',
  ToLocationId: '', // or one of MOVEMENTS
  within: [],
  afterText: '',
  arrivalText: '',
  TransitionId: '',
  FinaleId: '',
  VariableId: null,
  LocationId: '',
  operator: '+',
  value: null,
  conditions: [],
  otherwiseText: ''
});

let editingKey = $state(null);
let original = null; // the consequence before editing it, or null if it was just added
let form = $state(emptyForm());
// What a new consequence has from another one is only shown, and can be changed later with "Edit"
let isActionFixed = $state(false);
let areConditionsFixed = $state(false);
// The consequences whose conditions are being changed together: { originals, conditions }. The lists are replaced, not changed
let sharedEdit = $state.raw(null);

const getEntities = (type) => {
  const entities = dataMap.get(type) || [];
  // An unsaved status is not in dataMap
  return type === `${entityType}-status` && isUnsavedStatusId(status?.id) ? [...entities, status] : entities;
};
const findEntity = (type, id) => getEntities(type).find(e => e.id === Number(id));
const getStatusesOf = (type, ownerId) =>
  ownerId
    ? getEntities(`${type}-status`).filter(s =>
        s[OWNER_ID[type]] === Number(ownerId) && !(type === entityType && pendingChanges.isStatusDiscarded(s.id))
      )
    : [];

// The consequences of the status, including the unsaved changes
let consequences = $derived(statusId ? pendingChanges.getConsequences(statusId) : []);
let editing = $derived(consequences.find(c => c.key === editingKey));

// The engine matches on canonical words, so offer only those
const getCanonicalWords = (type) => words.filter(w => w.type === type && w.CanonicalId === w.id);
let zeroActionWords = $derived(getCanonicalWords('_0_action'));
let oneActionWords = $derived(getCanonicalWords('_1_action'));
let twoActionWords = $derived(getCanonicalWords('_2_action'));
// In Japanese the particle of the supplement plays the role of a preposition
let prepositionWords = $derived([...getCanonicalWords('preposition'), ...getCanonicalWords('particle')]);

const findWord = (id) => words.find(w => w.id === Number(id)) ?? pendingChanges.findNewWord(Number(id));
const toCanonicalId = (id) => findWord(id)?.CanonicalId ?? id;

let thisOwnerId = $derived(findEntity(`${entityType}-status`, statusId)?.[OWNER_ID[entityType]]);

// The variables which the player can take, and give to a character or put in a container: see amounts.js in the engine
let items = $derived(getEntities('variable').filter(({ itemName }) => itemName));
// Not if the story uses the word for something else
let receiveWord = $derived(twoActionWords.find(({ text }) => text === RECEIVE_VERBS[entityType]));
let thisOwner = $derived(findEntity(entityType, thisOwnerId));
let canReceive = $derived(
  form.isReceive || Boolean(receiveWord && items.length > 0 && (entityType === 'character' || thisOwner?.container))
);
/** What follows the variable: "give money to this" */
let receivePreposition = $derived(entityType === 'character' ? 'to' : (thisOwner?.container ?? 'in'));
// Where the amount of a variable can change. The main character has the value
let amountLocations = $derived.by(() => {
  const main = getEntities('character').find(c => isMainCharacter('character', c, dataMap.get('story')));
  return getEntities('location').filter(({ id }) => id !== main?.InventoryId).toSorted((a, b) => a.name.localeCompare(b.name));
});
let isOnItem = $derived(items.some(({ id }) => id === form.VariableId));

let isZeroAction = $derived(findWord(form.ActionId)?.type === '_0_action');
let isTwoAction = $derived(!form.isReceive && findWord(form.ActionId)?.type === '_2_action');
let supplementStatuses = $derived(form.supplementType ? getStatusesOf(form.supplementType, form.supplementId) : []);

let isAnySupplementStatus = $derived(form.SupplementStatusId === ANY_STATUS);
// If it can be in any status, the initial one says what it is
const getInitialStatusId = (statuses) => String((statuses.find(isInitial) ?? statuses[0])?.id ?? '');
let supplementStatusId = $derived(isAnySupplementStatus ? getInitialStatusId(supplementStatuses) : form.SupplementStatusId);

let isThis = $derived(form.targetType === THIS);
let target = $derived(isThis ? entityType : form.targetType);
let targetStatuses = $derived(target ? getStatusesOf(target, isThis ? thisOwnerId : form.targetId) : []);
/** Where a consequence can move its target: a thing not in itself, and a character not in a thing */
let destinations = $derived.by(() => {
  const things = getEntities('thing');
  const locations = getEntities('location');
  if (target === 'character') {
    const contentsIds = getHiddenLocationIds([], things);
    return locations.filter(({ id }) => !contentsIds.has(id));
  }
  const thing = target === 'thing' ? findEntity('thing', isThis ? thisOwnerId : form.targetId) : null;
  return thing ? locations.filter(({ id }) => !isInside(id, thing, things)) : locations;
});
// Another character, without a command: it can choose where to go, and the player reads when it leaves or arrives
let canMoveByItself = $derived.by(() => {
  if (!form.moment || target !== 'character') return false;
  const character = findEntity('character', isThis ? thisOwnerId : form.targetId);
  return Boolean(character) && !isMainCharacter('character', character, dataMap.get('story'));
});
let isAnnouncedMove = $derived(canMoveByItself && Boolean(form.ToLocationId));
let hasMovement = $derived(MOVEMENTS.includes(form.ToLocationId));
let places = $derived.by(() => {
  const hiddenIds = getHiddenLocationIds(getEntities('character'), getEntities('thing'));
  return getEntities('location').filter(({ id }) => !hiddenIds.has(id)).toSorted((a, b) => a.name.localeCompare(b.name));
});
let isAnyStatus = $derived(!isThis && form.BeforeStatusId === ANY_STATUS);
// If the target can be in any status, the initial one says what the target is
let beforeStatusId = $derived.by(() => {
  if (isThis) return String(statusId);
  if (isAnyStatus) return getInitialStatusId(targetStatuses);
  return form.BeforeStatusId;
});

let isComplete = $derived(Boolean(
  (form.ActionId || form.moment) &&
  (!form.isReceive || form.GivenVariableId) &&
  (!isTwoAction || (form.PrepositionId && supplementStatusId)) &&
  (target === 'variable' ? form.VariableId && isOperationValid(form) : beforeStatusId) &&
  (target !== 'location' || form.AfterStatusId) &&
  areConditionsValid(form.conditions, form.moment)
));
let hasError = $derived(
  Boolean(pendingChanges.getWordError(Number(form.ActionId))) ||
  [form, ...form.conditions].some(({ VariableId }) => pendingChanges.getVariableError(VariableId))
);

// Consequences of the same action are listed together, with the inherited ones
let groups = $derived(
  (statusId ? pendingChanges.getConsequenceGroups(statusId) : []).map(group => ({
    ...group,
    label: getActionParts(group.items[0]),
    isOwn: group.state === 'own' || group.state === 'overrides',
    // all that is known of a negated action, if the initial status does not have it any more
    items: group.items.filter(c => !c.negated)
  }))
);

const closeForm = () => {
  editingKey = null;
  original = null;
  isActionFixed = false;
  areConditionsFixed = false;
  sharedEdit = null;
};

// Close the form when the status changes, after saving, or when another status is deleted
$effect(() => {
  statusId;
  pendingChanges.version;
  closeForm();
});

const setRow = (key, row) =>
  pendingChanges.setConsequences(statusId, consequences.map(c => (c.key === key ? row : c)));
const removeRow = (key) => pendingChanges.setConsequences(statusId, consequences.filter(c => c.key !== key));

const resetFields = (...fields) => {
  const empty = emptyForm();
  for (const field of fields) {
    form[field] = empty[field];
  }
};

const handleSupplementTypeChange = () => resetFields('supplementId', 'SupplementStatusId');
const handleSupplementChange = () => {
  form.SupplementStatusId = ANY_STATUS;
};
const handleTargetTypeChange = () =>
  resetFields('targetId', 'BeforeStatusId', 'AfterStatusId', 'visibility', 'ToLocationId', 'within', 'VariableId', 'LocationId', 'operator', 'value');
const handleTargetChange = () => {
  resetFields('AfterStatusId');
  form.BeforeStatusId = ANY_STATUS;
};

const handleAdd = () => {
  const added = pendingChanges.createConsequence();
  form = emptyForm();
  added.form = emptyForm();
  pendingChanges.setConsequences(statusId, [...consequences, added]);
  original = null;
  editingKey = added.key;
};

const isOnThis = (c) => c.target === entityType && c.BeforeStatusId === statusId && !c.anyStatus;

const toForm = (c) => {
  const toValue = (id) => (id ? String(id) : '');
  const ownerOf = (type, id) => findEntity(`${type}-status`, id)?.[OWNER_ID[type]];
  const onThis = isOnThis(c);
  return c.form ? { ...c.form } : {
    ActionId: toValue(toCanonicalId(c.ActionId)),
    isReceive: c.isReceive,
    GivenVariableId: toValue(c.GivenVariableId),
    moment: c.moment ?? '',
    PrepositionId: toValue(toCanonicalId(c.PrepositionId)),
    supplementType: c.supplement ?? '',
    supplementId: c.supplement ? toValue(ownerOf(c.supplement, c.SupplementStatusId)) : '',
    SupplementStatusId: c.anySupplementStatus ? ANY_STATUS : toValue(c.SupplementStatusId),
    targetType: onThis ? THIS : c.target,
    targetId: onThis ? '' : toValue(ownerOf(c.target, c.BeforeStatusId)),
    BeforeStatusId: onThis ? '' : c.anyStatus ? ANY_STATUS : toValue(c.BeforeStatusId),
    AfterStatusId: toValue(c.AfterStatusId),
    visibility: c.afterVisibility === true ? 'visible' : c.afterVisibility === false ? 'invisible' : '',
    ToLocationId: c.movement ?? toValue(c.ToLocationId),
    within: c.within ?? [],
    afterText: c.afterText || '',
    arrivalText: c.arrivalText || '',
    TransitionId: toValue(c.TransitionId),
    FinaleId: toValue(c.FinaleId),
    VariableId: c.VariableId,
    LocationId: toValue(c.LocationId),
    operator: c.operator ?? '+',
    value: c.value,
    conditions: c.conditions ?? [],
    otherwiseText: c.otherwiseText || ''
  };
};

const handleEdit = (c) => {
  form = toForm(c);
  original = c;
  editingKey = c.key;
};

const handleActionSelect = (id) => {
  form.isReceive = id === RECEIVE;
  form.moment = MOMENTS.includes(id) ? id : '';
  form.ActionId = form.isReceive ? String(receiveWord.id) : form.moment ? '' : id;
  if (form.isReceive) {
    if (items.length === 1) form.GivenVariableId = String(items[0].id);
  } else {
    form.GivenVariableId = '';
  }
  form.conditions = form.conditions.filter(({ type }) => {
    const { isOnlyReceived, isOnlyTimed } = conditionTypes[type];
    return (!isOnlyReceived || form.isReceive) && (!isOnlyTimed || form.moment);
  });
  handleFormChange();
};

/** "every 2 turns, if coins >= 4 and it is lit". After "as soon as" there is no "if" */
const getConditionParts = (conditions, moment) => {
  const join = (list) =>
    list.flatMap((condition, index) => [...(index > 0 ? [' and '] : []), ...conditionTypes[condition.type].describe(condition)]);
  if (isOnConditions(moment)) return join(conditions);
  const frequencies = conditions.filter(isFrequency);
  const others = conditions.filter((condition) => !isFrequency(condition));
  if (others.length === 0) return join(frequencies);
  return [...join(frequencies), frequencies.length > 0 ? ', if ' : 'if ', ...join(others)];
};

// Every change to the form is applied to the consequence, which is saved together with the entity
const handleFormChange = () => {
  // after changing the action or the target
  if (hasMovement && !canMoveByItself) resetFields('ToLocationId', 'within');
  const toId = (value) => (value ? Number(value) : null);
  const supplement = isTwoAction ? form.supplementType || null : null;
  const isLocation = target === 'location';
  setRow(editingKey, toConsequenceRow({
    key: editing.key,
    id: editing.id,
    savedType: editing.savedType,
    type: getConsequenceType(entityType, isZeroAction, supplement, target, { isReceive: form.isReceive, isTimed: Boolean(form.moment) }),
    isZeroAction,
    isReceive: form.isReceive,
    GivenVariableId: toId(form.GivenVariableId),
    isTimed: Boolean(form.moment),
    moment: form.moment || null,
    supplement,
    target,
    ActionId: toId(form.ActionId),
    PrepositionId: isTwoAction ? toId(form.PrepositionId) : null,
    SupplementStatusId: isTwoAction ? toId(supplementStatusId) : null,
    anySupplementStatus: isTwoAction && isAnySupplementStatus,
    BeforeStatusId: toId(beforeStatusId),
    anyStatus: isAnyStatus,
    AfterStatusId: toId(form.AfterStatusId),
    afterVisibility: !isLocation && form.visibility ? form.visibility === 'visible' : null,
    ToLocationId: isLocation || hasMovement ? null : toId(form.ToLocationId),
    movement: hasMovement ? form.ToLocationId : null,
    within: hasMovement ? $state.snapshot(form.within) : null,
    afterText: form.afterText,
    arrivalText: isAnnouncedMove ? form.arrivalText : '',
    TransitionId: toId(form.TransitionId),
    FinaleId: toId(form.FinaleId),
    ...(target === 'variable' ? {
      VariableId: form.VariableId,
      LocationId: isOnItem ? toId(form.LocationId) : null,
      operator: form.operator,
      value: form.value
    } : {}),
    conditions: $state.snapshot(form.conditions),
    // nobody asked for what happens without a command
    otherwiseText: form.moment ? '' : form.otherwiseText,
    form: isComplete ? undefined : $state.snapshot(form)
  }));
};

/** Adds a consequence with the same action as another one */
const addToActionOf = (c, data = {}) => {
  const { ActionId, isReceive, GivenVariableId, moment, PrepositionId, supplementType, supplementId, SupplementStatusId } = toForm(c);
  const action = { ActionId, isReceive, GivenVariableId, moment, PrepositionId, supplementType, supplementId, SupplementStatusId };
  handleAdd();
  Object.assign(form, { ...action, ...data });
  handleFormChange();
  // what is wrong or missing must be changed here
  isActionFixed = !c.form && !pendingChanges.getWordError(c.ActionId);
};

/** Without the "otherwise" text: one is enough for the same conditions */
const handleAddWithSameConditions = (c) => {
  addToActionOf(c, { conditions: toForm(c).conditions });
  areConditionsFixed = !c.conditions.some(({ VariableId }) => pendingChanges.getVariableError(VariableId));
};

let isSharedEditComplete = $derived(Boolean(sharedEdit && areConditionsValid(sharedEdit.conditions, sharedEdit.originals[0].moment)));
let hasSharedEditError = $derived(
  Boolean(sharedEdit?.conditions.some(({ VariableId }) => pendingChanges.getVariableError(VariableId)))
);

const setRows = (rows) => {
  const byKey = new Map(rows.map(row => [row.key, row]));
  pendingChanges.setConsequences(statusId, consequences.map(c => byKey.get(c.key) ?? c));
};

// As handleFormChange, for all the consequences with the same conditions. It always starts from the originals, so that their
// "otherwise" texts come back if all the conditions are removed and then another one is added
const handleSharedConditionsChange = (conditions) => {
  sharedEdit = { ...sharedEdit, conditions };
  setRows(sharedEdit.originals.map(c => toConsequenceRow({
    ...c,
    conditions,
    form: areConditionsValid(conditions, c.moment) ? undefined : { ...toForm(c), conditions }
  })));
};

const handleSharedEditCancel = () => {
  setRows(sharedEdit.originals);
  closeForm();
};

const handleCancel = () => {
  if (original) {
    setRow(editingKey, original);
  } else {
    removeRow(editingKey);
  }
  closeForm();
};

const handleDelete = (c, { state, items }) => {
  const isLast = state === 'overrides' && items.length === 1;
  const note = isLast ? ' Those of the initial status will apply again to this action.' : '';
  if (confirm(`Are you sure you want to delete this consequence?${note}`)) {
    removeRow(c.key);
  }
};

const getStatusLabel = (type, id) => findEntity(`${type}-status`, id)?.label || '(No label)';

// The summaries are lists of texts and of entities, `{ type, id }` or `{ type: "automatic", name }`, as those of `describe` in
// rule-types.js: the list of the consequences shows the entities as buttons
const getOwnerParts = (type, id, statusLabel = getStatusLabel(type, id)) => {
  const status = findEntity(`${type}-status`, id);
  const owner = status && findEntity(type, status[OWNER_ID[type]]);
  return [owner ? { type, id: owner.id } : type, ` (${statusLabel})`];
};

function getActionParts(c) {
  if (c.moment) return [MOMENT_LABELS[c.moment]];
  if (!c.ActionId) return ['(No action)'];
  const verb = findWord(c.ActionId)?.text ?? `Action ${c.ActionId}`;
  if (c.isReceive) return [`${verb} `, { type: 'variable', id: c.GivenVariableId }, ` ${receivePreposition} this`];
  const parts = [c.isZeroAction ? verb : `${verb} this`];
  if (c.supplement) {
    const statusLabel = c.anySupplementStatus ? 'any status' : undefined;
    parts.push(` ${findWord(c.PrepositionId)?.text ?? ''} `, ...getOwnerParts(c.supplement, c.SupplementStatusId, statusLabel));
  }
  return parts;
}

const getTargetParts = (c) => {
  if (c.target === 'variable') {
    const place = c.LocationId ? [' in ', { type: 'location', id: c.LocationId }] : [];
    return ['variable ', { type: 'variable', id: c.VariableId }, ...place];
  }
  return isOnThis(c) ? ['this'] : getOwnerParts(c.target, c.BeforeStatusId, c.anyStatus ? 'any status' : undefined);
};

/** An inventory and the contents of a thing are not places: they have no form, and what is shown is who or what has them */
const getLocationParts = (id) => {
  const character = getEntities('character').find(({ InventoryId }) => InventoryId === id);
  if (character) return [{ type: 'character', id: character.id }, ' inventory'];
  const thing = getEntities('thing').find(({ ContentsId }) => ContentsId === id);
  if (thing) return [{ type: 'thing', id: thing.id }, ' contents'];
  return [{ type: 'location', id }];
};

/** As they are shown: a status is only its label, because it has no form of its own */
const expandParts = (parts) =>
  parts.flatMap(part => {
    if (part.type === 'location') return getLocationParts(part.id);
    return part.type?.endsWith('-status') ? [getStatusLabel(part.type.replace(/-status$/, ''), part.id)] : [part];
  });

// The new entities are not in dataMap until they are saved
const getPartName = ({ type, id, name }) => {
  if (type === 'automatic') return name;
  const unsaved = { variable: pendingChanges.newVariables, 'text-group': pendingChanges.newTextGroups }[type] ?? [];
  return (unsaved.find(entity => entity.id === id) ?? findEntity(type, id))?.name ?? `${type.replace('-', ' ')} ${id}`;
};

const toText = (parts) => parts.map(part => (part.type ? getPartName(part) : part)).join('');

/**
 * The consequences of an action with the same conditions, in any order, are shown together. Those without conditions are the
 * first, and an incomplete one is alone
 */
const getBlocks = (items) => {
  const blocks = new Map();
  for (const c of items) {
    const conditions = c.form ? null : c.conditions;
    const key = c.form
      ? c.key
      : JSON.stringify((conditions ?? []).map(condition => JSON.stringify(conditionTypes[condition.type].describe(condition))).toSorted());
    if (!blocks.has(key)) blocks.set(key, { key, conditions, items: [] });
    blocks.get(key).items.push(c);
  }
  return [...blocks.values()].toSorted((a, b) => Boolean(a.conditions) - Boolean(b.conditions));
};

const getEffectParts = (c) => {
  if (c.target === 'variable') return [`${OPERATION_LABELS[c.operator]} ${c.value}`];
  const effects = [];
  if (c.AfterStatusId && (c.anyStatus || c.AfterStatusId !== c.BeforeStatusId)) {
    effects.push([`status changes to ${getStatusLabel(c.target, c.AfterStatusId)}`]);
  }
  if (c.afterVisibility === true) effects.push(['becomes visible']);
  if (c.afterVisibility === false) effects.push(['becomes invisible']);
  if (c.ToLocationId) effects.push(['moves to ', { type: 'location', id: c.ToLocationId }]);
  if (c.movement) {
    const within = (c.within ?? []).flatMap((id, index) => [index > 0 ? ', ' : ' only in ', { type: 'location', id }]);
    effects.push([c.movement === 'wander' ? 'wanders' : 'follows the main character', ...within]);
  }
  if (effects.length === 0) {
    effects.push([c.afterText ? 'feedback only' : 'no change']);
  }
  return effects.flatMap((parts, index) => (index > 0 ? [', ', ...parts] : parts));
};

const openPart = (type, entity) => {
  if (type !== entityType || entity.id !== thisOwnerId) openEntity(type, entity); // the one of this form is already open
};

// Options for the select snippet
const byName = (entities) => entities.map(e => ({ value: String(e.id), label: e.name }));
const byLabel = (statuses) => statuses.map(s => ({ value: String(s.id), label: s.label || '(No label)' }));
const byText = (list) => list.map(w => ({ value: String(w.id), label: w.text }));
const plain = (list) => list.map(value => ({ value, label: value }));
</script>

{#snippet select(field, label, options, onchange = () => {}, emptyLabel = '')}
  <div class="form-floating mb-2">
    <select
      id="consequence-{field}-{statusId}"
      class="form-select"
      bind:value={form[field]}
      {onchange}>
      <option value="">{emptyLabel}</option>
      {#each options as option (option.value)}
        <option value={option.value}>{option.label}</option>
      {/each}
    </select>
    <label for="consequence-{field}-{statusId}">{label}</label>
  </div>
{/snippet}

{#snippet actionSummary(consequence)}
  <span class="small text-muted me-1">{getActionPrefix(consequence.moment)}</span>
  <span class="fw-bold">{@render summary(getActionParts(consequence))}</span>
  {#if consequence.isZeroAction}{ZERO_ACTION_NOTES[entityType]}{/if}
  {#if consequence.moment}{getMomentNote(consequence.moment)}{/if}
{/snippet}

<!-- `isLink` is for the list: a click on an entity would close an open form. An entity which is not saved yet has no form -->
{#snippet summary(parts, isLink = false)}
  {#each expandParts(parts) as part, index (index)}
    {#if part.type}
      {const isAutomatic = $derived(part.type === 'automatic')}
      {const type = $derived(isAutomatic ? 'automatic-variable' : part.type)}
      {const entity = $derived(
        isAutomatic ? getAutomaticVariables().find(({ name }) => name === part.name) : findEntity(type, part.id)
      )}
      {#if isLink && entity}
        <EntityButton
          {entity}
          entityType={type}
          title={isAutomatic ? 'automatic variable' : undefined}
          onclick={() => openPart(type, entity)} />
      {:else if isAutomatic || type === 'variable'}
        <VariableName name={getPartName(part)} />
      {:else}
        {getPartName(part)}
      {/if}
    {:else}
      {part}
    {/if}
  {/each}
{/snippet}

{#snippet effectsSummary(consequence, isLink = false)}
  {@render summary([...getTargetParts(consequence), ': ', ...getEffectParts(consequence)], isLink)}
{/snippet}

{#snippet conditionsSummary(conditions, moment, isLink = false)}
  {@render summary(getConditionParts(conditions, moment), isLink)}
{/snippet}

{#snippet textGroupSelect(field, label)}
  <div class="mb-2">
    <TextGroupSelect
      id="consequence-{field}-{statusId}"
      {label}
      value={form[field]}
      textGroups={getEntities('text-group')}
      onSelect={(id) => {
        form[field] = id;
        // Escape restores the previous choice without an event which bubbles
        handleFormChange();
      }}
    />
  </div>
{/snippet}

<div class="container-fluid px-0">
  {#if editing}
    <ReadOnlyWhileLive>
    <!-- The events bubble up to here after the form has been updated -->
    <div class="card" onchange={handleFormChange} oninput={handleFormChange}>
      <div class="card-body p-2">
        {#if isActionFixed}
          <div class="mb-2">
            {@render actionSummary(editing)}
          </div>
        {:else}
          <div class="small text-muted mb-1">{getActionPrefix(form.moment)}</div>
          <div class="row gx-2">
            <div class="col-4">
              <ActionSelect
                id="consequence-ActionId-{statusId}"
                value={form.isReceive ? RECEIVE : form.moment || form.ActionId}
                types={entityType === 'location' ? ['_0_action'] : undefined}
                onSelect={handleActionSelect}>
                {#if entityType !== 'location'}
                  <optgroup label="... this">
                    {#each oneActionWords as word (word.id)}
                      <option value={String(word.id)}>{word.text}</option>
                    {/each}
                  </optgroup>
                  <optgroup label="... this with / to / on something">
                    {#each twoActionWords as word (word.id)}
                      <option value={String(word.id)}>{word.text}</option>
                    {/each}
                  </optgroup>
                {/if}
                {#if canReceive}
                  <optgroup label="... a variable {receivePreposition} this">
                    <option value={RECEIVE}>{RECEIVE_VERBS[entityType]}</option>
                  </optgroup>
                {/if}
                <optgroup label="... alone">
                  {#each zeroActionWords as word (word.id)}
                    <option value={String(word.id)}>{word.text}</option>
                  {/each}
                </optgroup>
                <optgroup label="Without a command">
                  {#each MOMENTS as moment (moment)}
                    <option value={moment}>{MOMENT_LABELS[moment]}</option>
                  {/each}
                </optgroup>
              </ActionSelect>
            </div>
            {#if form.isReceive}
              <div class="col-4">
                {@render select('GivenVariableId', 'Given variable', byName(items))}
              </div>
              <div class="col-4 d-flex align-items-center mb-2">{receivePreposition} this</div>
            {:else if form.moment}
              <div class="col-8 d-flex align-items-center mb-2">{getMomentNote(form.moment)}</div>
            {:else if isZeroAction}
              <div class="col-8 d-flex align-items-center mb-2">{ZERO_ACTION_NOTES[entityType]}</div>
            {:else if entityType !== 'location'}
              <div class="col-2 d-flex align-items-center mb-2">this</div>
            {/if}
            {#if isTwoAction}
              <div class="col-6">
                {@render select('PrepositionId', 'Preposition', byText(prepositionWords))}
              </div>
              <div class="col-4">
                {@render select('supplementType', 'Type', plain(ACTORS), handleSupplementTypeChange)}
              </div>
              {#if form.supplementType}
                <div class="col-4">
                  {@render select('supplementId', form.supplementType, byName(getEntities(form.supplementType)), handleSupplementChange)}
                </div>
              {/if}
              {#if form.supplementId}
                <div class="col-4">
                  {@render select('SupplementStatusId', 'in status', [{ value: ANY_STATUS, label: 'Any status' }, ...byLabel(supplementStatuses)])}
                </div>
              {/if}
            {/if}
          </div>
        {/if}

        {#if areConditionsFixed}
          <div class="mb-2">
            {#if !isOnConditions(editing.moment)}<span class="text-muted me-1"><i class="bi bi-question-diamond-fill h5 align-middle me-2 ms-1"></i></span>{/if}
            {@render conditionsSummary(editing.conditions, editing.moment)}
          </div>
        {:else}
          <ConditionList
            id="consequence-conditions-{statusId}"
            conditions={form.conditions}
            {getStatusesOf}
            hasGiven={form.isReceive}
            isTimed={Boolean(form.moment)}
            isOnConditions={isOnConditions(form.moment)}
            onChange={(conditions) => {
              form.conditions = conditions;
              handleFormChange();
            }} />
          {#if form.conditions.length > 0 && !form.moment}
            <div class="form-floating mb-2">
              <textarea
                id="consequence-otherwiseText-{statusId}"
                class="form-control"
                style="min-height: 80px;"
                bind:value={form.otherwiseText}
                placeholder="Optional text"></textarea>
              <label for="consequence-otherwiseText-{statusId}">Otherwise, answer</label>
            </div>
          {/if}
        {/if}

        <div class="small text-muted mb-1">then</div>
        <div class="row gx-2">
          <div class="col-4">
            {@render select('targetType', 'Target', plain([THIS, ...TARGETS]), handleTargetTypeChange)}
          </div>
          {#if target && target !== 'variable' && !isThis}
            <div class="col-4">
              {@render select('targetId', target, byName(getEntities(target)), handleTargetChange)}
            </div>
            {#if form.targetId}
              <div class="col-4">
                {@render select('BeforeStatusId', 'if in status', [{ value: ANY_STATUS, label: 'Any status' }, ...byLabel(targetStatuses)])}
              </div>
            {/if}
          {/if}
        </div>

        {#if target === 'variable'}
          <div class="row gx-2">
            <VariableFields
              id="consequence-variable-{statusId}"
              operators={OPERATION_LABELS}
              VariableId={form.VariableId}
              operator={form.operator}
              value={form.value}
              onChange={(data) => {
                Object.assign(form, data);
                handleFormChange();
              }} />
          </div>
          {#if isOnItem}
            {@render select('LocationId', 'Where', byName(amountLocations), undefined, 'Carried by the main character')}
          {/if}
          <div class="small text-muted mb-2">
            The value can be random: <code>random(6)</code> is from 1 to 6, and <code>random(10, 20)</code> from 10 to 20
          </div>
        {/if}

        {#if target && (beforeStatusId || target === 'variable')}
          {#if target !== 'variable'}
            <div class="small text-muted mb-1">changes as follows</div>
            <div class="row gx-2">
              <div class="col-4">
                {@render select('AfterStatusId', 'New status', byLabel(targetStatuses), undefined, target === 'location' ? '' : 'No change')}
              </div>
              {#if target !== 'location'}
                <div class="col-4">
                  {@render select('visibility', 'Visibility', [
                    { value: 'visible', label: 'Becomes visible' },
                    { value: 'invisible', label: 'Becomes invisible' }
                  ], undefined, 'No change')}
                </div>
                <div class="col-4">
                  {@render select('ToLocationId', 'Moves to', [
                    ...(canMoveByItself ? MOVEMENTS.map(value => ({ value, label: MOVEMENT_LABELS[value] })) : []),
                    ...byName(destinations)
                  ], undefined, 'No change')}
                </div>
              {/if}
            </div>
            {#if hasMovement}
              <LocationListField
                id="consequence-within-{statusId}"
                label="Only in these locations"
                emptyLabel="Anywhere"
                locations={places}
                value={form.within}
                onChange={(ids) => {
                  form.within = ids;
                  handleFormChange();
                }} />
              <div class="small text-muted mb-2">
                One step at each time, through the exits which are open and do not require a verb. If there is no way, it stays where it is
              </div>
            {/if}
          {/if}
          <div class="row gx-2">
            <div class="col-12">
              <div class="form-floating mb-2">
                <textarea
                  id="consequence-afterText-{statusId}"
                  class="form-control"
                  style="min-height: 80px;"
                  bind:value={form.afterText}
                  placeholder="Optional feedback text"></textarea>
                <label for="consequence-afterText-{statusId}">{isAnnouncedMove ? 'Text when it leaves' : 'Feedback'}</label>
              </div>
              {#if isAnnouncedMove}
                <div class="form-floating mb-2">
                  <textarea
                    id="consequence-arrivalText-{statusId}"
                    class="form-control"
                    style="min-height: 80px;"
                    bind:value={form.arrivalText}
                    placeholder="Optional text"></textarea>
                  <label for="consequence-arrivalText-{statusId}">Text when it arrives</label>
                </div>
                <div class="small text-muted mb-2">
                  The player reads them only if the main character is there. If they are empty, the game says that the character
                  leaves or arrives
                </div>
              {:else if form.moment && entityType !== 'location'}
                <div class="small text-muted mb-2">The player reads it only if they can see this {entityType}, or what changes</div>
              {/if}
            </div>
            <div class="col-6">
              {@render textGroupSelect('TransitionId', 'Transition')}
            </div>
            <div class="col-6">
              {@render textGroupSelect('FinaleId', 'Finale')}
            </div>
          </div>
        {/if}

        {#if !isComplete}
          <div class="small text-danger mb-2">Complete the consequence to be able to save</div>
        {/if}
        <button type="button" class="btn btn-sm btn-success me-2" disabled={!isComplete || hasError} onclick={closeForm}>
          Done
        </button>
        <button type="button" class="btn btn-sm btn-secondary" onclick={handleCancel}>
          Cancel
        </button>
      </div>
    </div>
    </ReadOnlyWhileLive>
  {:else if sharedEdit}
    <ReadOnlyWhileLive>
    <div class="card">
      <div class="card-body p-2">
        <div class="mb-2">{@render actionSummary(sharedEdit.originals[0])}</div>
        <ConditionList
          id="consequence-shared-conditions-{statusId}"
          conditions={sharedEdit.conditions}
          {getStatusesOf}
          hasGiven={sharedEdit.originals[0].isReceive}
          isTimed={sharedEdit.originals[0].isTimed}
          isOnConditions={isOnConditions(sharedEdit.originals[0].moment)}
          onChange={handleSharedConditionsChange} />
        <div class="small text-muted mb-1">then</div>
        <ul class="list-unstyled mb-2">
          {#each sharedEdit.originals as consequence (consequence.key)}
            <li><i class="bi bi-arrow-return-right me-1"></i> {@render effectsSummary(consequence)}</li>
          {/each}
        </ul>
        {#if !isSharedEditComplete}
          <div class="small text-danger mb-2">Complete the conditions to be able to save</div>
        {/if}
        <button
          type="button"
          class="btn btn-sm btn-success me-2"
          disabled={!isSharedEditComplete || hasSharedEditError}
          onclick={closeForm}>
          Done
        </button>
        <button type="button" class="btn btn-sm btn-secondary" onclick={handleSharedEditCancel}>
          Cancel
        </button>
      </div>
    </div>
    </ReadOnlyWhileLive>
  {:else}
    {#if groups.length === 0}
      <div class="small text-muted mb-2">What happens when the player does something, or when time passes</div>
    {/if}
    {#each groups as group (group.key)}
      <div class="list-group mb-2">
        <div class="list-group-item px-2 py-1 d-flex justify-content-between align-items-center">
          <div>
            <span
              class={['fw-bold me-1', { 'opacity-50': !group.isOwn, 'text-decoration-line-through': group.state === 'negated' }]}>{@render summary(group.label, true)}</span>
            <InheritanceBadge state={group.state} />
            {#if pendingChanges.getWordError(group.items[0]?.ActionId)}
              <span class="badge bg-danger">{pendingChanges.getWordError(group.items[0].ActionId)}</span>
            {/if}
          </div>
          <div class="text-nowrap ms-2">
            <ReadOnlyWhileLive>
            {#if group.state === 'inherited'}
              <button
                type="button"
                class="btn btn-sm btn-outline-primary me-1"
                onclick={() => pendingChanges.overrideConsequences(statusId, group)}>
                Override
              </button>
              <button
                type="button"
                class="btn btn-sm btn-outline-danger"
                onclick={() => pendingChanges.negateConsequences(statusId, group)}>
                Negate
              </button>
            {:else if group.state !== 'own'}
              <button
                type="button"
                class="btn btn-sm btn-outline-secondary"
                onclick={() => pendingChanges.restoreConsequences(statusId, group)}>
                Restore inherited
              </button>
            {/if}
            {#if group.isOwn && (group.items[0]?.ActionId || group.items[0]?.moment)}
              <button
                type="button"
                class="btn btn-sm btn-outline-primary ms-1"
                aria-label="Add Consequence to {toText(group.label)}"
                onclick={() => addToActionOf(group.items[0])}>
                Add Consequence
              </button>
            {/if}
            </ReadOnlyWhileLive>
          </div>
        </div>
        {#each getBlocks(group.items) as block (block.key)}
          {#if block.conditions}
            <div class="list-group-item px-2 py-1 d-flex justify-content-between align-items-center">
              <div class={{ 'opacity-50': !group.isOwn }}>
                {#if !isOnConditions(block.items[0].moment)}<i class="bi bi-question-diamond-fill h5 align-middle me-2 ms-1"></i>{/if}
                {@render conditionsSummary(block.conditions, block.items[0].moment, true)}
              </div>
              {#if group.isOwn}
                <div class="text-nowrap ms-2">
                  <ReadOnlyWhileLive>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-primary me-1"
                    onclick={() => (sharedEdit = { originals: block.items, conditions: block.conditions })}>
                    Edit conditions
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-primary"
                    onclick={() => handleAddWithSameConditions(block.items[0])}>
                    Add with same conditions
                  </button>
                  </ReadOnlyWhileLive>
                </div>
              {/if}
            </div>
          {/if}
          {#each block.items as consequence (consequence.key)}
            <div class={['list-group-item pe-2', block.conditions ? 'ps-4' : 'ps-2']}>
              <div class="d-flex justify-content-between align-items-start">
                <div class={['flex-grow-1', !group.isOwn && 'opacity-50']}>
                  <div class={{ 'text-decoration-line-through': group.state === 'negated' }}>
                    <i class="bi bi-arrow-return-right me-1"></i>
                    {#if consequence.form}
                      <span class="badge bg-danger">Incomplete</span>
                    {:else}
                      {@render effectsSummary(consequence, true)}
                    {/if}
                    {#if consequence.TransitionId}
                      <span class="ms-2">Transition: {@render summary([{ type: 'text-group', id: consequence.TransitionId }], true)}</span>
                    {/if}
                    {#if consequence.FinaleId}
                      <span class="ms-2">Finale: {@render summary([{ type: 'text-group', id: consequence.FinaleId }], true)}</span>
                    {/if}
                  </div>
                  {#if consequence.afterText}
                    <div class="small text-muted ms-4">{consequence.afterText}</div>
                  {/if}
                  {#if consequence.arrivalText}
                    <div>
                      when it arrives
                      <div class="small text-muted ms-4">{consequence.arrivalText}</div>
                    </div>
                  {/if}
                  {#if consequence.otherwiseText}
                    <div>
                      otherwise
                      <div class="small text-muted ms-4">{consequence.otherwiseText}</div>
                    </div>
                  {/if}
                </div>
                {#if group.isOwn}
                  <div class="text-nowrap ms-2">
                    <ReadOnlyWhileLive>
                    <button type="button" class="btn btn-sm btn-outline-primary me-1" onclick={() => handleEdit(consequence)}>
                      Edit
                    </button>
                    <button type="button" class="btn btn-sm btn-outline-danger" onclick={() => handleDelete(consequence, group)}>
                      Delete
                    </button>
                    </ReadOnlyWhileLive>
                  </div>
                {/if}
              </div>
            </div>
          {/each}
        {/each}
      </div>
    {/each}
    <ReadOnlyWhileLive>
    <button type="button" class="btn btn-sm btn-outline-primary" onclick={handleAdd}>
      Add Consequence
    </button>
    </ReadOnlyWhileLive>
  {/if}
</div>
