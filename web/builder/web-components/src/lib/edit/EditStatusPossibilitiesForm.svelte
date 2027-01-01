<script>
import { getContext } from "svelte";
import ActionSelect from './ActionSelect.svelte';
import InheritanceBadge from './InheritanceBadge.svelte';
import { PENDING_CHANGES } from './pending-changes.svelte.js';

let {
  statusId = null,
  words = []
} = $props();

// Provided by the entity form that contains the status, which saves the changes
const pendingChanges = getContext(PENDING_CHANGES);

// Filter words for actions (action types)
// Only show "primary" action words (not referencing a Canonical word)
// Primary words have CanonicalId === id, while words referencing another canonical have CanonicalId !== id
let actionWords = $derived(
  words.filter(word => 
    (word.type === '_d_action' || 
    word.type === '_0_action' || 
    word.type === '_1_action' || 
    word.type === '_2_action') &&
    word.CanonicalId === word.id
  )
);

// The possibilities of the status, including the unsaved changes
let rows = $derived(statusId ? pendingChanges.getPossibilities(statusId) : []);

// Those of the status and the inherited ones, to show them
let entries = $derived(statusId ? pendingChanges.getPossibilityEntries(statusId) : []);

let editingKey = $state(null);
let original = null; // the possibility before editing it, or null if it was just added
let editing = $derived(rows.find(row => row.key === editingKey));

const closeForm = () => {
  editingKey = null;
  original = null;
};

// Close the form when the status changes, or after saving
$effect(() => {
  statusId;
  pendingChanges.version;
  closeForm();
});

const removeRow = (key) => pendingChanges.setPossibilities(statusId, rows.filter(row => row.key !== key));

const updateEditing = (changes) =>
  pendingChanges.setPossibilities(statusId, rows.map(row => (row.key === editingKey ? { ...row, ...changes } : row)));

const handleAdd = () => {
  const added = pendingChanges.createPossibility();
  pendingChanges.setPossibilities(statusId, [...rows, added]);
  original = null;
  editingKey = added.key;
};

const handleEdit = (row) => {
  original = row;
  editingKey = row.key;
};

const handleCancel = () => {
  if (original) {
    updateEditing(original);
  } else {
    removeRow(editingKey);
  }
  closeForm();
};

const handleOverride = (row) => {
  const { key } = pendingChanges.overridePossibility(statusId, row);
  original = null;
  editingKey = key;
};

const handleDelete = ({ row, state }) => {
  const note = state === 'overrides' ? ' The one of the initial status will apply again.' : '';
  if (confirm(`Are you sure you want to delete this possibility?${note}`)) {
    removeRow(row.key);
  }
};

const getActionText = (actionId) => {
  if (!actionId) return '(No action)';
  const word = actionWords.find(w => w.id === actionId) ?? pendingChanges.findNewWord(actionId);
  return word ? word.text : `Action ${actionId}`;
};
</script>

<div class="container-fluid px-0">
  {#if statusId}
    {#if editing}
      <div class="card">
        <div class="card-body p-2">
          <div class="row">
            <div class="col-4 pe-1">
                <ActionSelect
                    id="action-{statusId}"
                    value={editing.ActionId ? String(editing.ActionId) : ''}
                    emptyLabel="Select an action"
                    onSelect={(id) => updateEditing({ ActionId: Number(id) || null })}>
                    {#each actionWords as word (word.id)}
                        <option value={String(word.id)}>{word.text}</option>
                    {/each}
                </ActionSelect>
            </div>
            <div class="col-4 px-1">
                <div class="form-check">
                    <input 
                        class="form-check-input" 
                        type="checkbox" 
                        id="possible-{statusId}"
                        checked={editing.possible}
                        onchange={(e) => updateEditing({ possible: e.currentTarget.checked })}>
                    <label class="form-check-label" for="possible-{statusId}">
                        Possible
                    </label>
                </div>
            </div>
            <div class="col-4 ps-1">
                <div class="form-check">
                    <input 
                        class="form-check-input" 
                        type="checkbox" 
                        id="important-{statusId}"
                        checked={editing.important}
                        onchange={(e) => updateEditing({ important: e.currentTarget.checked })}>
                    <label class="form-check-label" for="important-{statusId}">
                        Important
                    </label>
                </div>
            </div>
          </div>
          <div class="form-floating mb-2">
            <textarea 
              id="feedback-{statusId}"
              class="form-control" 
              rows="2"
              value={editing.feedback}
              oninput={(e) => updateEditing({ feedback: e.currentTarget.value })}
              placeholder="Optional feedback text"></textarea>
            <label for="feedback-{statusId}">Feedback</label>
          </div>
          {#if !editing.ActionId}
            <div class="small text-danger mb-2">Select an action to be able to save</div>
          {/if}
          <div>
            <button 
              type="button" 
              class="btn btn-sm btn-success me-2"
              disabled={!editing.ActionId || Boolean(pendingChanges.getWordError(editing.ActionId))}
              onclick={closeForm}>
              Done
            </button>
            <button 
              type="button" 
              class="btn btn-sm btn-secondary"
              onclick={handleCancel}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    {/if}
    
    {#if entries.length > 0 && !editing}
    <div class="list-group mb-2">
      {#each entries as entry (`${entry.state} ${entry.row.key}`)}
        {const possibility = $derived(entry.row)}
        {const isOwn = $derived(entry.state === 'own' || entry.state === 'overrides')}
        <div class="list-group-item px-2">
          <div class="d-flex justify-content-between align-items-start">
            <div class="flex-grow-1">
              <InheritanceBadge state={entry.state} />
              <div class={{ 'opacity-50': !isOwn, 'text-decoration-line-through': entry.state === 'negated' }}>
                <span class="fw-bold">{getActionText(possibility.ActionId)}</span>
                <span class="badge {possibility.possible ? 'bg-success' : 'bg-danger'} ms-1">
                  {possibility.possible ? 'Possible' : 'Not Possible'}
                </span>
                {#if pendingChanges.getWordError(possibility.ActionId)}
                  <span class="badge bg-danger ms-1">{pendingChanges.getWordError(possibility.ActionId)}</span>
                {/if}
                {#if possibility.important}
                  <span class="badge bg-info ms-1">Important</span>
                {/if}
              </div>
              {#if possibility.feedback}
                <div class={['small text-muted mt-1', !isOwn && 'opacity-50']}>{possibility.feedback}</div>
              {/if}
            </div>
            <div class="text-nowrap ms-2">
              {#if isOwn}
                <button
                  type="button"
                  class="btn btn-sm btn-outline-primary me-1"
                  onclick={() => handleEdit(possibility)}>
                  Edit
                </button>
                <button
                  type="button"
                  class="btn btn-sm btn-outline-danger"
                  onclick={() => handleDelete(entry)}>
                  Delete
                </button>
              {:else if entry.state === 'inherited'}
                <button
                  type="button"
                  class="btn btn-sm btn-outline-primary me-1"
                  onclick={() => handleOverride(possibility)}>
                  Override
                </button>
                <button
                  type="button"
                  class="btn btn-sm btn-outline-danger"
                  onclick={() => pendingChanges.negatePossibility(statusId, possibility)}>
                  Negate
                </button>
              {/if}
              {#if entry.state === 'overrides' || entry.state === 'negated'}
                <button
                  type="button"
                  class="btn btn-sm btn-outline-secondary"
                  onclick={() => pendingChanges.restorePossibility(statusId, possibility)}>
                  Restore inherited
                </button>
              {/if}
            </div>
          </div>
        </div>
      {/each}
    </div>
    {/if}

    {#if !editing}
    <div>
      <button 
        type="button" 
        class="btn btn-sm btn-outline-primary"
        onclick={handleAdd}>
        Add Possibility
      </button>
    </div>
    {/if}

  {/if}
</div>

