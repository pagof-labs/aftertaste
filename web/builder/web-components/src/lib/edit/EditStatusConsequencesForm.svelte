<script>
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { getContext } from "svelte";
import ActionSelect from './ActionSelect.svelte';
import ConditionList from './ConditionList.svelte';
import InheritanceBadge from './InheritanceBadge.svelte';
import { isUnsavedStatusId } from './form-utils.js';
import { getHiddenLocationIds, isInside } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
import { isInitial } from "../../../../../../aftertaste/brew/engine/adb/inheritance.js";
import TextGroupSelect from './TextGroupSelect.svelte';
import VariableFields from './VariableFields.svelte';
import VariableName from '../VariableName.svelte';
import { conditionTypes, isConditionValid, isOperationValid, variableOperations } from "../../../../../../aftertaste/brew/engine/adb/rule-types.js";
import { PENDING_CHANGES, getConsequenceType, toConsequenceRow } from './pending-changes.svelte.js';

let {
  status = null,
  statusId = null,
  words = [],
  entityType = 'thing' // 'thing' | 'location' | 'character'
} = $props();

// Provided by the entity form that contains the status, which saves the changes
const pendingChanges = getContext(PENDING_CHANGES);

const ACTORS = ['thing', 'character'];
const TARGETS = ['thing', 'location', 'character', 'variable'];
const OPERATION_LABELS = Object.fromEntries(Object.entries(variableOperations).map(([key, { label }]) => [key, label]));
const THIS = 'this';
const ANY_STATUS = 'any';

// Verbs used alone have no complement: they are those of what surrounds the main character
const ZERO_ACTION_NOTES = {
  thing: 'while having this in the inventory',
  location: 'while being here',
  character: 'if this is the main character'
};

// Foreign key from a status to its thing / location / character
const OWNER_ID = { thing: 'ThingId', location: 'LocationId', character: 'CharacterId' };

const emptyForm = () => ({
  ActionId: '',
  PrepositionId: '',
  supplementType: '',
  supplementId: '',
  SupplementStatusId: '',
  targetType: '',
  targetId: '',
  BeforeStatusId: '',
  AfterStatusId: '',
  visibility: '',
  ToLocationId: '',
  afterText: '',
  TransitionId: '',
  FinaleId: '',
  VariableId: null,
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

let isZeroAction = $derived(findWord(form.ActionId)?.type === '_0_action');
let isTwoAction = $derived(findWord(form.ActionId)?.type === '_2_action');
let supplementStatuses = $derived(form.supplementType ? getStatusesOf(form.supplementType, form.supplementId) : []);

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
let isAnyStatus = $derived(!isThis && form.BeforeStatusId === ANY_STATUS);
// If the target can be in any status, the initial one says what the target is
let beforeStatusId = $derived.by(() => {
  if (isThis) return String(statusId);
  if (isAnyStatus) return String((targetStatuses.find(isInitial) ?? targetStatuses[0])?.id ?? '');
  return form.BeforeStatusId;
});

let isComplete = $derived(Boolean(
  form.ActionId &&
  (!isTwoAction || (form.PrepositionId && form.SupplementStatusId)) &&
  (target === 'variable' ? form.VariableId && isOperationValid(form) : beforeStatusId) &&
  (target !== 'location' || form.AfterStatusId) &&
  form.conditions.every(isConditionValid)
));
let hasError = $derived(
  Boolean(pendingChanges.getWordError(Number(form.ActionId))) ||
  [form, ...form.conditions].some(({ VariableId }) => pendingChanges.getVariableError(VariableId))
);

// Consequences of the same action are listed together, with the inherited ones
let groups = $derived(
  (statusId ? pendingChanges.getConsequenceGroups(statusId) : []).map(group => ({
    ...group,
    label: getActionLabel(group.items[0]),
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
const handleSupplementChange = () => resetFields('SupplementStatusId');
const handleTargetTypeChange = () =>
  resetFields('targetId', 'BeforeStatusId', 'AfterStatusId', 'visibility', 'ToLocationId', 'VariableId', 'operator', 'value');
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
    PrepositionId: toValue(toCanonicalId(c.PrepositionId)),
    supplementType: c.supplement ?? '',
    supplementId: c.supplement ? toValue(ownerOf(c.supplement, c.SupplementStatusId)) : '',
    SupplementStatusId: toValue(c.SupplementStatusId),
    targetType: onThis ? THIS : c.target,
    targetId: onThis ? '' : toValue(ownerOf(c.target, c.BeforeStatusId)),
    BeforeStatusId: onThis ? '' : c.anyStatus ? ANY_STATUS : toValue(c.BeforeStatusId),
    AfterStatusId: toValue(c.AfterStatusId),
    visibility: c.afterVisibility === true ? 'visible' : c.afterVisibility === false ? 'invisible' : '',
    ToLocationId: toValue(c.ToLocationId),
    afterText: c.afterText || '',
    TransitionId: toValue(c.TransitionId),
    FinaleId: toValue(c.FinaleId),
    VariableId: c.VariableId,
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

// Every change to the form is applied to the consequence, which is saved together with the entity
const handleFormChange = () => {
  const toId = (value) => (value ? Number(value) : null);
  const supplement = isTwoAction ? form.supplementType || null : null;
  const isLocation = target === 'location';
  setRow(editingKey, toConsequenceRow({
    key: editing.key,
    id: editing.id,
    savedType: editing.savedType,
    type: getConsequenceType(entityType, isZeroAction, supplement, target),
    isZeroAction,
    supplement,
    target,
    ActionId: toId(form.ActionId),
    PrepositionId: isTwoAction ? toId(form.PrepositionId) : null,
    SupplementStatusId: isTwoAction ? toId(form.SupplementStatusId) : null,
    BeforeStatusId: toId(beforeStatusId),
    anyStatus: isAnyStatus,
    AfterStatusId: toId(form.AfterStatusId),
    afterVisibility: !isLocation && form.visibility ? form.visibility === 'visible' : null,
    ToLocationId: isLocation ? null : toId(form.ToLocationId),
    afterText: form.afterText,
    TransitionId: toId(form.TransitionId),
    FinaleId: toId(form.FinaleId),
    ...(target === 'variable' ? { VariableId: form.VariableId, operator: form.operator, value: form.value } : {}),
    conditions: $state.snapshot(form.conditions),
    otherwiseText: form.otherwiseText,
    form: isComplete ? undefined : $state.snapshot(form)
  }));
};

/** Adds a consequence with the same action as another one */
const addToActionOf = (c, data = {}) => {
  const { ActionId, PrepositionId, supplementType, supplementId, SupplementStatusId } = toForm(c);
  handleAdd();
  Object.assign(form, { ActionId, PrepositionId, supplementType, supplementId, SupplementStatusId, ...data });
  handleFormChange();
  // what is wrong or missing must be changed here
  isActionFixed = !c.form && !pendingChanges.getWordError(c.ActionId);
};

/** Without the "otherwise" text: one is enough for the same conditions */
const handleAddWithSameConditions = (c) => {
  addToActionOf(c, { conditions: toForm(c).conditions });
  areConditionsFixed = !c.conditions.some(({ VariableId }) => pendingChanges.getVariableError(VariableId));
};

let isSharedEditComplete = $derived(Boolean(sharedEdit?.conditions.every(isConditionValid)));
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
    form: conditions.every(isConditionValid) ? undefined : { ...toForm(c), conditions }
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

const getOwnerLabel = (type, id, statusLabel = getStatusLabel(type, id)) => {
  const status = findEntity(`${type}-status`, id);
  const owner = status && findEntity(type, status[OWNER_ID[type]]);
  return `${owner?.name ?? type} (${statusLabel})`;
};

function getActionLabel(c) {
  if (!c.ActionId) return '(No action)';
  let label = findWord(c.ActionId)?.text ?? `Action ${c.ActionId}`;
  if (!c.isZeroAction) label += ' this';
  if (c.supplement) {
    label += ` ${findWord(c.PrepositionId)?.text ?? ''} ${getOwnerLabel(c.supplement, c.SupplementStatusId)}`;
  }
  return label;
}

const getVariableName = (id) =>
  (pendingChanges.newVariables.find(variable => variable.id === id) ?? findEntity('variable', id))?.name ?? `variable ${id}`;

const getTargetLabel = (c) => {
  return isOnThis(c) ? 'this' : getOwnerLabel(c.target, c.BeforeStatusId, c.anyStatus ? 'any status' : undefined);
};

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

const getEffects = (c) => {
  if (c.target === 'variable') return `${OPERATION_LABELS[c.operator]} ${c.value}`;
  const effects = [];
  if (c.AfterStatusId && (c.anyStatus || c.AfterStatusId !== c.BeforeStatusId)) {
    effects.push(`status changes to ${getStatusLabel(c.target, c.AfterStatusId)}`);
  }
  if (c.afterVisibility === true) effects.push('becomes visible');
  if (c.afterVisibility === false) effects.push('becomes invisible');
  if (c.ToLocationId) {
    effects.push(`moves to ${findEntity('location', c.ToLocationId)?.name ?? `location ${c.ToLocationId}`}`);
  }
  if (effects.length === 0) {
    effects.push(c.afterText ? 'feedback only' : 'no change');
  }
  return effects.join(', ');
};

const getTextGroupName = (id) =>
  (pendingChanges.newTextGroups.find(group => group.id === id) ?? findEntity('text-group', id))?.name ?? `text group ${id}`;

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
  <span class="small text-muted me-1">When the player does</span>
  <span class="fw-bold">{getActionLabel(consequence)}</span>
  {#if consequence.isZeroAction}{ZERO_ACTION_NOTES[entityType]}{/if}
{/snippet}

{#snippet effectsSummary(consequence)}
  {#if consequence.target === 'variable'}variable <VariableName name={getVariableName(consequence.VariableId)} />{:else}{getTargetLabel(consequence)}{/if}: {getEffects(consequence)}
{/snippet}

{#snippet conditionsSummary(conditions)}
  {#each conditions as condition, index (index)}
    {index > 0 ? ' and ' : ''}{#each conditionTypes[condition.type].describe(condition) as part, i (i)}{#if part.type === 'variable'}<VariableName name={getVariableName(part.id)} />{:else if part.type === 'automatic'}<VariableName name={part.name} />{:else if part.type}{findEntity(part.type, part.id)?.name ?? `${part.type} ${part.id}`}{:else}{part}{/if}{/each}
  {/each}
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
    <!-- The events bubble up to here after the form has been updated -->
    <div class="card" onchange={handleFormChange} oninput={handleFormChange}>
      <div class="card-body p-2">
        {#if isActionFixed}
          <div class="mb-2">
            {@render actionSummary(editing)}
          </div>
        {:else}
          <div class="small text-muted mb-1">When the player does</div>
          <div class="row gx-2">
            <div class="col-4">
              <ActionSelect
                id="consequence-ActionId-{statusId}"
                value={form.ActionId}
                types={entityType === 'location' ? ['_0_action'] : undefined}
                onSelect={(id) => {
                  form.ActionId = id;
                  handleFormChange();
                }}>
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
                <optgroup label="... alone">
                  {#each zeroActionWords as word (word.id)}
                    <option value={String(word.id)}>{word.text}</option>
                  {/each}
                </optgroup>
              </ActionSelect>
            </div>
            {#if isZeroAction}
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
                  {@render select('SupplementStatusId', 'in status', byLabel(supplementStatuses))}
                </div>
              {/if}
            {/if}
          </div>
        {/if}

        {#if areConditionsFixed}
          <div class="mb-2">
            <span class="small text-muted me-1">only if</span>
            {@render conditionsSummary(editing.conditions)}
          </div>
        {:else}
          <ConditionList
            id="consequence-conditions-{statusId}"
            conditions={form.conditions}
            onChange={(conditions) => {
              form.conditions = conditions;
              handleFormChange();
            }} />
          {#if form.conditions.length > 0}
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
                  {@render select('ToLocationId', 'Moves to', byName(destinations), undefined, 'No change')}
                </div>
              {/if}
            </div>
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
                <label for="consequence-afterText-{statusId}">Feedback</label>
              </div>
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
  {:else if sharedEdit}
    <div class="card">
      <div class="card-body p-2">
        <div class="mb-2">{@render actionSummary(sharedEdit.originals[0])}</div>
        <ConditionList
          id="consequence-shared-conditions-{statusId}"
          conditions={sharedEdit.conditions}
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
  {:else}
    {#each groups as group (group.key)}
      <div class="list-group mb-2">
        <div class="list-group-item px-2 py-1 d-flex justify-content-between align-items-center">
          <div>
            <span
              class={['fw-bold me-1', { 'opacity-50': !group.isOwn, 'text-decoration-line-through': group.state === 'negated' }]}>{group.label}</span>
            <InheritanceBadge state={group.state} />
            {#if pendingChanges.getWordError(group.items[0]?.ActionId)}
              <span class="badge bg-danger">{pendingChanges.getWordError(group.items[0].ActionId)}</span>
            {/if}
          </div>
          <div class="text-nowrap ms-2">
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
            {#if group.isOwn && group.items[0]?.ActionId}
              <button
                type="button"
                class="btn btn-sm btn-outline-primary ms-1"
                aria-label="Add Consequence to {group.label}"
                onclick={() => addToActionOf(group.items[0])}>
                Add Consequence
              </button>
            {/if}
          </div>
        </div>
        {#each getBlocks(group.items) as block (block.key)}
          {#if block.conditions}
            <div class="list-group-item px-2 py-1 d-flex justify-content-between align-items-center">
              <div class={['small', !group.isOwn && 'opacity-50']}>only if {@render conditionsSummary(block.conditions)}</div>
              {#if group.isOwn}
                <div class="text-nowrap ms-2">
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
                      {@render effectsSummary(consequence)}
                    {/if}
                    {#if consequence.TransitionId}
                      <span class="badge bg-info ms-1">Transition: {getTextGroupName(consequence.TransitionId)}</span>
                    {/if}
                    {#if consequence.FinaleId}
                      <span class="badge bg-warning ms-1">Finale: {getTextGroupName(consequence.FinaleId)}</span>
                    {/if}
                  </div>
                  {#if consequence.afterText}
                    <div class="small text-muted mt-1">{consequence.afterText}</div>
                  {/if}
                  {#if consequence.otherwiseText}
                    <div class="small text-muted mt-1">Otherwise: {consequence.otherwiseText}</div>
                  {/if}
                </div>
                {#if group.isOwn}
                  <div class="text-nowrap ms-2">
                    <button type="button" class="btn btn-sm btn-outline-primary me-1" onclick={() => handleEdit(consequence)}>
                      Edit
                    </button>
                    <button type="button" class="btn btn-sm btn-outline-danger" onclick={() => handleDelete(consequence, group)}>
                      Delete
                    </button>
                  </div>
                {/if}
              </div>
            </div>
          {/each}
        {/each}
      </div>
    {/each}
    <button type="button" class="btn btn-sm btn-outline-primary" onclick={handleAdd}>
      Add Consequence
    </button>
  {/if}
</div>
