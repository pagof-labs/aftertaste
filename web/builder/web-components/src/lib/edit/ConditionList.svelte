<script>
import { conditionTypes } from "../../../../../../aftertaste/brew/engine/adb/rule-types.js";
import VariableFields from "./VariableFields.svelte";

// The conditions of a consequence: see rule-types.js in the engine
let {
  id,
  conditions = [], // the incomplete ones have null for what is missing
  onChange = (conditions) => {}
} = $props();

const { operators } = conditionTypes.variable;

const update = (index, data) =>
  onChange(conditions.map((condition, i) => (i === index ? { ...condition, ...data } : condition)));
const add = () => {
  // another condition is often the other end of a range
  const VariableId = conditions.at(-1)?.VariableId ?? null;
  const operator = conditions.at(-1)?.operator === ">=" ? "<=" : ">=";
  onChange([...conditions, { type: "variable", VariableId, operator, value: null }]);
};
</script>

<div role="group" aria-label="only if">
  {#if conditions.length > 0}
    <div class="small text-muted mb-1">only if {conditions.length > 1 ? "all of these are true" : ""}</div>
  {/if}
  {#each conditions as condition, index (index)}
    <div class="row gx-2" role="group" aria-label="only if {index + 1}">
      <VariableFields
        id="{id}-{index}"
        {operators}
        VariableId={condition.VariableId}
        operator={condition.operator}
        value={condition.value}
        onChange={(data) => update(index, data)} />
      <div class="col-1 d-flex align-items-center mb-2">
        <button
          type="button"
          class="btn btn-sm btn-outline-danger"
          aria-label="Remove"
          title="Remove"
          onclick={() => onChange(conditions.filter((_, i) => i !== index))}><i class="bi bi-x-lg" aria-hidden="true"></i></button>
      </div>
    </div>
  {/each}
  <button type="button" class="btn btn-sm btn-outline-primary mb-2" onclick={add}>Add condition</button>
  {#if conditions.length === 1}
    <span class="small text-muted ms-2">For a range, add a second one: at least 5, and at most 10</span>
  {/if}
</div>
