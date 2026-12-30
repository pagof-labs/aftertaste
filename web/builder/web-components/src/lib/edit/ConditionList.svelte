<script>
import { conditionTypes } from "../../../../../../aftertaste/brew/engine/adb/rule-types.js";
import ThingPlaceFields from "./ThingPlaceFields.svelte";
import VariableFields from "./VariableFields.svelte";

// The conditions of a consequence: see rule-types.js in the engine
let {
  id,
  conditions = [], // the incomplete ones have null for what is missing
  onChange = (conditions) => {}
} = $props();

const update = (index, data) =>
  onChange(conditions.map((condition, i) => (i === index ? { ...condition, ...data } : condition)));
const addOnVariable = () => {
  // another condition is often the other end of a range
  const last = conditions.findLast(({ type }) => type === "variable");
  const VariableId = last?.VariableId ?? null;
  const operator = last?.operator === ">=" ? "<=" : ">=";
  onChange([...conditions, { type: "variable", VariableId, operator, value: null }]);
};
const addOnThing = () => onChange([...conditions, { type: "thing", ThingId: null, operator: "in", LocationId: null }]);
</script>

<div role="group" aria-label="only if">
  {#if conditions.length > 0}
    <div class="small text-muted mb-1">only if {conditions.length > 1 ? "all of these are true" : ""}</div>
  {/if}
  {#each conditions as condition, index (index)}
    <div class="row gx-2" role="group" aria-label="only if {index + 1}">
      {#if condition.type === "thing"}
        <ThingPlaceFields
          id="{id}-{index}"
          operators={conditionTypes.thing.operators}
          ThingId={condition.ThingId}
          operator={condition.operator}
          LocationId={condition.LocationId}
          onChange={(data) => update(index, data)} />
      {:else}
        <VariableFields
          id="{id}-{index}"
          operators={conditionTypes.variable.operators}
          VariableId={condition.VariableId}
          operator={condition.operator}
          value={condition.value}
          onChange={(data) => update(index, data)} />
      {/if}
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
  <button type="button" class="btn btn-sm btn-outline-primary mb-2 me-1" onclick={addOnVariable}>Add condition on a variable</button>
  <button type="button" class="btn btn-sm btn-outline-primary mb-2" onclick={addOnThing}>Add condition on a thing</button>
  {#if conditions.length === 1 && conditions[0].type === "variable"}
    <span class="small text-muted ms-2">For a range, add a second one: at least 5, and at most 10</span>
  {/if}
</div>
