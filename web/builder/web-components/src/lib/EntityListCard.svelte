<script>
import EntityButton from './EntityButton.svelte';

let {
  collectionLabel,
  entityLabel,
  entityType,
  entities: entitiesProp = [],
  loading = false,
  name = entity => entity.name,
  cols = 6,
  edit = (entity) => {},
  add = () => {},
  filter = (entity) => true
} = $props();

// Ensure entities is always an array to prevent filter errors
const entities = $derived(Array.isArray(entitiesProp) ? entitiesProp : []);

const editClick = (entity) => {
  edit(entity);
}

const filteredEntities = $derived.by(() => {
  return entities
    .filter((entity, index, array) => filter(entity))
    .sort((a, b) => {
      const nameA = name(a) || '';
      const nameB = name(b) || '';
      return nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
    });
});

const addClick = (event) => {
  add();
}

</script>

<div class="card mt-3 entity-list-card">
  <div class="card-body p-1 bg-light-subtle">
    <div class="d-flex justify-content-between align-items-center ms-1 mb-1">
      <h6 class="card-title mb-0">{collectionLabel}</h6>
      <button class="btn btn-sm btn-outline-primary" onclick={addClick}>
        Add {entityLabel}
      </button>
    </div>
    <div class="card-objects bg-dark">
      {#if loading && filteredEntities.length == 0}
      <bwc-placeholder lines="6"></bwc-placeholder>
      {:else}
        <div class="d-flex flex-wrap">
          {#each filteredEntities as entity (entity.id)}
          <EntityButton {entity} {entityType} onclick={editClick} label={name} />
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>

