<script>
import { getContext } from "svelte";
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
  onChange = (data) => {} // receives only the field which changes
} = $props();

// Provided by the entity form, which creates the new variables when it is saved
const pendingChanges = getContext(PENDING_CHANGES);

const variables = $derived((dataMap.get("variable") ?? []).toSorted((a, b) => a.name.localeCompare(b.name)));

const parseValue = (text) => (text.trim() === "" ? null : Number(text));
</script>

<div class="col-5">
  <div class="form-floating mb-2">
    <SelectWithNew
      id="{id}-VariableId"
      label="Variable"
      noun="variable"
      value={VariableId === null ? "" : String(VariableId)}
      newEntities={pendingChanges.newVariables}
      onCreate={pendingChanges.createVariable}
      onRename={pendingChanges.renameVariable}
      error={pendingChanges.getVariableError(VariableId)}
      onSelect={(selected) => onChange({ VariableId: selected ? Number(selected) : null })}>
      {#snippet before()}
        <option value=""></option>
      {/snippet}
      {#each variables as variable (variable.id)}
        <option value={String(variable.id)}>{variable.name}</option>
      {/each}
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
    <input
      type="number"
      step="1"
      id="{id}-value"
      class={["form-control", { "is-invalid": value !== null && !Number.isSafeInteger(value) }]}
      {value}
      oninput={(e) => onChange({ value: parseValue(e.currentTarget.value) })}
      placeholder="Value">
    <label for="{id}-value">Value</label>
  </div>
</div>
