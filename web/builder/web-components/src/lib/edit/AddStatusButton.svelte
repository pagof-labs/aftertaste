<script>
import { isInitial } from "../../../../../../aftertaste/brew/engine/adb/inheritance.js";

let {
  statuses = [], // the statuses that can be cloned
  disabled = false,
  onAdd = (sourceId) => {} // sourceId: the id of the status to clone, or null for an empty one, which inherits
} = $props();

// The id of the status to clone, or null for an empty one, which inherits from the initial status
let selectedId = $state(null);

let options = $derived(statuses.filter(s => s.label));
let hasInitial = $derived(options.some(isInitial));
// Go back to the default if the chosen status is no longer there
let sourceId = $derived(options.some(s => s.id === selectedId) ? selectedId : null);

const getOptionText = (id) => {
  const status = options.find(s => s.id === id);
  if (status) return `cloning "${status.label}"`;
  return hasInitial ? 'inheriting from "initial"' : "from scratch";
};
</script>

{#snippet option(id)}
  <li>
    <button
      type="button"
      class="dropdown-item {id === sourceId ? 'active' : ''}"
      aria-current={id === sourceId}
      onclick={() => (selectedId = id)}>
      {getOptionText(id)}
    </button>
  </li>
{/snippet}

<div class="btn-group" role="group" aria-label="Add status">
  <button type="button" class="btn btn-sm btn-outline-primary" {disabled} onclick={() => onAdd(sourceId)}>
    Add status
  </button>
  <div class="btn-group" role="group">
    <button
      type="button"
      class="btn btn-sm btn-primary dropdown-toggle"
      data-bs-toggle="dropdown"
      aria-expanded="false"
      {disabled}>
      {getOptionText(sourceId)}
    </button>
    <ul class="dropdown-menu" style="max-height: 300px; overflow-y: auto;">
      {@render option(null)}
      {#if options.length > 0}
        <li><hr class="dropdown-divider"></li>
      {/if}
      {#each options as status (status.id)}
        {@render option(status.id)}
      {/each}
    </ul>
  </div>
</div>
