<script>
import { getContext } from "svelte";
import { getHiddenLocationIds } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
import { isNumberValid, normalizeRandom, parseRandom } from "../../../../../../aftertaste/brew/engine/utils/random-numbers.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { PENDING_CHANGES } from "./pending-changes.svelte.js";
import SelectWithNew from "./SelectWithNew.svelte";

// A variable, an operator and a value: three columns of the row which contains them
let {
  id,
  operators, // { [operator]: name }
  VariableId = null,
  operator,
  value = null, // a number, or the text of a random one. null if it is missing
  automaticNames = [], // the automatic variables which can be chosen
  automatic = null, // the name of the chosen one, instead of VariableId
  random = null, // the text of the random number, if `automatic` is "random"
  LocationId = null, // instead of the value, if it is "location"
  onChange = (data) => {} // receives only the field which changes. It can be `automatic`
} = $props();

// Provided by the entity form, which creates the new variables when it is saved
const pendingChanges = getContext(PENDING_CHANGES);

const AUTOMATIC_LABELS = { random: "random number", given: "amount received", "status-turns": "turns in this status" };

const sortByName = (entities) => (entities ?? []).toSorted((a, b) => a.name.localeCompare(b.name));
const variables = $derived(sortByName(dataMap.get("variable")));
// the hero is never in an inventory or in a container
const hiddenIds = $derived(getHiddenLocationIds(dataMap.get("character") ?? [], dataMap.get("thing") ?? []));
const locations = $derived(sortByName(dataMap.get("location")).filter(({ id }) => !hiddenIds.has(id)));

const handleSelect = (selected) => {
  if (automaticNames.includes(selected)) onChange({ automatic: selected });
  else onChange({ VariableId: selected ? Number(selected) : null });
};

// What is not a number stays as it is, because it can be a random one which is still being written
const parseValue = (text) => {
  if (text.trim() === "") return null;
  return /^\s*-?\d+\s*$/.test(text) ? Number(text) : text;
};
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
            <option value={name}>{AUTOMATIC_LABELS[name] ?? name}</option>
          {/each}
        </optgroup>
      {/if}
    </SelectWithNew>
  </div>
  {#if automatic === "random"}
    <div class="form-floating mb-2">
      <input
        type="text"
        id="{id}-random"
        class={["form-control", { "is-invalid": random && !parseRandom(random) }]}
        value={random}
        oninput={(e) => onChange({ random: e.currentTarget.value })}
        onchange={(e) => onChange({ random: normalizeRandom(e.currentTarget.value) })}
        autocomplete="off"
        placeholder="Random number">
      <label for="{id}-random">Random number</label>
      <div class="invalid-feedback">Write random(6), or random(10, 20)</div>
    </div>
  {/if}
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
        type="text"
        id="{id}-value"
        class={["form-control", { "is-invalid": value !== null && !isNumberValid(value) }]}
        {value}
        oninput={(e) => onChange({ value: parseValue(e.currentTarget.value) })}
        onchange={(e) => onChange({ value: normalizeRandom(parseValue(e.currentTarget.value)) })}
        autocomplete="off"
        title="A whole number, or a random one: random(6), or random(10, 20)"
        placeholder="Value">
      <label for="{id}-value">Value</label>
      <div class="invalid-feedback">A whole number, random(6), or random(10, 20)</div>
    {/if}
  </div>
</div>
