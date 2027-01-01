<script>
import { getHiddenLocationIds, isInside } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";

// Where a thing or a character is, or the status of one of them or of a location: the fields of a condition
let {
  id,
  operators, // { [operator]: name }
  type = "thing", // or "character" or "location"
  entityId = null,
  operator,
  isOnStatus = false, // whether the operator is about the status, instead of the place
  LocationId = null, // for a thing also an inventory, or the contents of another one
  StatusId = null,
  getStatusesOf = (type, ownerId) => [], // also those which are not saved yet
  onChange = (data) => {} // receives only the fields which change
} = $props();

const sortByName = (entities) => (entities ?? []).toSorted((a, b) => a.name.localeCompare(b.name));
const things = $derived(sortByName(dataMap.get("thing")));
const hiddenIds = $derived(getHiddenLocationIds(dataMap.get("character") ?? [], things));
// an inventory and the contents of a thing are not places, and have no statuses to choose
const entities = $derived(
  type === "thing" ? things : sortByName(dataMap.get(type)).filter(({ id }) => type !== "location" || !hiddenIds.has(id))
);
const ENTITY_FIELDS = {
  thing: { idField: "ThingId", label: "Thing" },
  character: { idField: "CharacterId", label: "Character" },
  location: { idField: "LocationId", label: "Location" }
};
const { idField, label: entityLabel } = $derived(ENTITY_FIELDS[type]);
const statuses = $derived(
  isOnStatus ? getStatusesOf(type, entityId).map(({ id, label }) => ({ id, name: label || "(No label)" })) : []
);

/** A thing is never inside itself, and a character never in an inventory or in a thing */
const canContain = (locationId, id) => {
  if (type === "character") return !hiddenIds.has(locationId);
  const thing = things.find((other) => other.id === id);
  return !thing || !isInside(locationId, thing, things);
};
// the chosen one is always there, also if something was moved after choosing it
const locations = $derived(
  sortByName(dataMap.get("location")).filter((location) => location.id === LocationId || canContain(location.id, entityId))
);

const toId = (value) => (value ? Number(value) : null);
const handleEntityChange = (newId) => {
  if (isOnStatus) onChange({ [idField]: newId, StatusId: null });
  else onChange({ [idField]: newId, ...(canContain(LocationId, newId) ? {} : { LocationId: null }) });
};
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
  {@render select(idField, entityLabel, entityId, entities, handleEntityChange)}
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
  {#if isOnStatus}
    {@render select("StatusId", "Status", StatusId, statuses, (statusId) => onChange({ StatusId: statusId }))}
  {:else}
    {@render select("LocationId", "Location", LocationId, locations, (locationId) => onChange({ LocationId: locationId }))}
  {/if}
</div>
