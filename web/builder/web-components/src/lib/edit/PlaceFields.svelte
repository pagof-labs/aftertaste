<script>
import { isInside } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";

// Where a thing is: the fields of a condition
let {
  id,
  operators, // { [operator]: name }
  ThingId = null,
  operator,
  LocationId = null, // also an inventory, or the contents of a thing
  onChange = (data) => {} // receives only the fields which change
} = $props();

const sortByName = (entities) => (entities ?? []).toSorted((a, b) => a.name.localeCompare(b.name));
const things = $derived(sortByName(dataMap.get("thing")));

/** A thing is never inside itself */
const canContain = (locationId, thingId) => {
  const thing = things.find((other) => other.id === thingId);
  return !thing || !isInside(locationId, thing, things);
};
// the chosen one is always there, also if something was moved after choosing it
const locations = $derived(
  sortByName(dataMap.get("location")).filter((location) => location.id === LocationId || canContain(location.id, ThingId))
);

const toId = (value) => (value ? Number(value) : null);
const handleThingChange = (thingId) =>
  onChange({ ThingId: thingId, ...(canContain(LocationId, thingId) ? {} : { LocationId: null }) });
</script>

{#snippet select(field, label, value, entities, onSelect)}
  <div class="form-floating mb-2">
    <select
      id="{id}-{field}"
      class="form-select"
      value={value === null ? "" : String(value)}
      onchange={(e) => onSelect(toId(e.currentTarget.value))}>
      <option value=""></option>
      {#each entities as entity (entity.id)}
        <option value={String(entity.id)}>{entity.name}</option>
      {/each}
    </select>
    <label for="{id}-{field}">{label}</label>
  </div>
{/snippet}

<div class="col-4">
  {@render select("ThingId", "Thing", ThingId, things, handleThingChange)}
</div>
<div class="col-3">
  <div class="form-floating mb-2">
    <select
      id="{id}-operator"
      class="form-select"
      value={operator}
      onchange={(e) => onChange({ operator: e.currentTarget.value })}>
      {#each Object.entries(operators) as [key, name] (key)}
        <option value={key}>{name}</option>
      {/each}
    </select>
    <label for="{id}-operator">Check</label>
  </div>
</div>
<div class="col-4">
  {@render select("LocationId", "Location", LocationId, locations, (locationId) => onChange({ LocationId: locationId }))}
</div>
