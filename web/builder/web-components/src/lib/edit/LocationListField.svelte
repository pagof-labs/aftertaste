<script>
// Some locations, added one at a time from a list
let {
  id,
  label,
  emptyLabel, // what it means that there are none
  locations = [], // those which can be added, in order
  value = [], // the ids of the chosen ones
  onChange = (ids) => {}
} = $props();

const chosen = $derived(locations.filter((location) => value.includes(location.id)));
const others = $derived(locations.filter((location) => !value.includes(location.id)));

const handleAdd = (e) => {
  const added = Number(e.currentTarget.value);
  // it is only for adding: the chosen ones are below
  e.currentTarget.value = "";
  if (added) onChange([...value, added]);
};
</script>

<div class="form-floating mb-2">
  <select {id} class="form-select" value="" onchange={handleAdd}>
    <option value="">{chosen.length > 0 ? "Add a location…" : emptyLabel}</option>
    {#each others as location (location.id)}
      <option value={String(location.id)}>{location.name}</option>
    {/each}
  </select>
  <label for={id}>{label}</label>
</div>
{#if chosen.length > 0}
  <ul class="list-unstyled d-flex flex-wrap gap-1 mb-2" aria-label={label}>
    {#each chosen as location (location.id)}
      <li>
        <button
          type="button"
          class="btn btn-sm btn-outline-secondary"
          aria-label="Remove {location.name}"
          title="Remove"
          onclick={() => onChange(value.filter((other) => other !== location.id))}>
          {location.name} <i class="bi bi-x-lg" aria-hidden="true"></i>
        </button>
      </li>
    {/each}
  </ul>
{/if}
