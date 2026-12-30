<script>
import { getContext } from "svelte";
import { getHiddenLocationIds } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { PENDING_CHANGES } from "./pending-changes.svelte.js";
import SelectWithNew from "./SelectWithNew.svelte";

// A variable, an operator and a value: three columns of the row which contains them
let {
  id,
  operators, // { [operator]: name }
  VariableId = null,
  operator,
  value = null, // null if it is missing
  automaticNames = [], // the automatic variables which can be chosen
  automatic = null, // the name of the chosen one, instead of VariableId
  LocationId = null, // instead of the value, if it is "location"
  onChange = (data) => {} // receives only the field which changes. It can be `automatic`
} = $props();

// Provided by the entity form, which creates the new variables when it is saved
const pendingChanges = getContext(PENDING_CHANGES);

const sortByName = (entities) => (entities ?? []).toSorted((a, b) => a.name.localeCompare(b.name));
const variables = $derived(sortByName(dataMap.get("variable")));
// the hero is never in an inventory or in a container
const hiddenIds = $derived(getHiddenLocationIds(dataMap.get("character") ?? [], dataMap.get("thing") ?? []));
const locations = $derived(sortByName(dataMap.get("location")).filter(({ id }) => !hiddenIds.has(id)));

const handleSelect = (selected) => {
  if (automaticNames.includes(selected)) onChange({ automatic: selected });
  else onChange({ VariableId: selected ? Number(selected) : null });
};

const parseValue = (text) => (text.trim() === "" ? null : Number(text));
</script>

<div class="col-5">
  <div class="form-floating mb-2">
    <SelectWithNew
      id="{id}-VariableId"
      label="Variable"
      noun="variable"
      value={automatic ?? (VariableId === null ? "" : String(VariableId))}
      newEntities={pendingChanges.newVariables}
      onCreate={pendingChanges.createVariable}
      onRename={pendingChanges.renameVariable}
      error={pendingChanges.getVariableError(VariableId)}
      onSelect={handleSelect}>
      {#snippet before()}
        <option value=""></option>
      {/snippet}
      {#each variables as variable (variable.id)}
        <option value={String(variable.id)}>{variable.name}</option>
      {/each}
      {#if automaticNames.length > 0}
        <optgroup label="Automatic">
          {#each automaticNames as name (name)}
            <option value={name}>{name}</option>
          {/each}
        </optgroup>
      {/if}
    </SelectWithNew>
  </div>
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
    <label for="{id}-operator">Operation</label>
  </div>
</div>
<div class="col-3">
  <div class="form-floating mb-2">
    {#if automatic === "location"}
      <select
        id="{id}-LocationId"
        class="form-select"
        value={LocationId === null ? "" : String(LocationId)}
        onchange={(e) => onChange({ LocationId: e.currentTarget.value ? Number(e.currentTarget.value) : null })}>
        <option value=""></option>
        {#each locations as location (location.id)}
          <option value={String(location.id)}>{location.name}</option>
        {/each}
      </select>
      <label for="{id}-LocationId">Location</label>
    {:else}
      <input
        type="number"
        step="1"
        id="{id}-value"
        class={["form-control", { "is-invalid": value !== null && !Number.isSafeInteger(value) }]}
        {value}
        oninput={(e) => onChange({ value: parseValue(e.currentTarget.value) })}
        placeholder="Value">
      <label for="{id}-value">Value</label>
    {/if}
  </div>
</div>
