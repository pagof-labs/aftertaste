<script>
import { conditionTypes, isByChance, isConditionValid, isFrequency } from "../../../../../../aftertaste/brew/engine/adb/rule-types.js";
import { parseRandom } from "../../../../../../aftertaste/brew/engine/utils/random-numbers.js";
import { getAutomaticNames, getChanceMax } from "../../../../core/automatic-variables.js";
import PlaceFields from "./PlaceFields.svelte";
import VariableFields from "./VariableFields.svelte";

// The conditions of a consequence: see rule-types.js in the engine
let {
  id,
  conditions = [], // the incomplete ones have null for what is missing
  hasGiven = false, // whether the consequence is about an amount which is received
  isTimed = false, // whether the consequence happens without a command
  isOnConditions = false, // whether it happens as soon as they are true
  getStatusesOf = (type, ownerId) => [], // the statuses of an entity, also those which are not saved yet
  onChange = (conditions) => {}
} = $props();

const update = (index, data) =>
  onChange(conditions.map((condition, i) => (i === index ? { ...condition, ...data } : condition)));
const isOnNumber = ({ type }) => ["variable", "turns", "chance", "given", "status-turns"].includes(type);
const isRandom = ({ type, value }) => type === "random" || parseRandom(value) !== null;
/** The first numbers for which "every" or "except every" is true, or null if the value is not a positive number */
const getExamples = ({ type, operator, value }) => {
  if (!Number.isInteger(value) || value < 1) return null;
  if (operator === "multiple-of") {
    // the others are never 0 when something happens
    const first = ["variable", "status-turns"].includes(type) ? 0 : 1;
    return [0, 1, 2].map((i) => (first + i) * value);
  }
  return value === 1 ? null : [1, 2, 3, 4, 5].filter((number) => number % value !== 0).slice(0, 3);
};
const addOnVariable = () => {
  // another condition is often the other end of a range
  const last = conditions.findLast(isOnNumber);
  const operator = last?.operator === ">=" ? "<=" : ">=";
  onChange([...conditions, { type: "variable", VariableId: null, ...last, operator, value: null }]);
};

// The type of a condition on an automatic variable is its name, and a random number is chosen in the same list
const isAutomatic = ({ type }) => type !== "variable";
const getSelectableNames = (condition) => {
  const names = [
    ...getAutomaticNames(),
    ...(hasGiven ? ["given"] : []),
    ...(isTimed ? ["status-turns"] : []),
    "random",
  ].filter((name) => !isOnConditions || !conditionTypes[name].isByChance);
  return isAutomatic(condition) && !names.includes(condition.type) ? [...names, condition.type] : names;
};

/** The condition is another one if its type changes: it must not keep the fields which only the old type has */
const changeVariable = (index, { automatic, ...data }) => {
  // a field which has the focus sends its change also when it is removed, together with its condition
  if (!conditions[index]) return;
  const { type, operator, value = null } = conditions[index];
  const newType = automatic ?? ("VariableId" in data ? "variable" : type);
  if (newType === type) {
    update(index, data);
    return;
  }
  const { operators, hasValue, hasRandom } = conditionTypes[newType];
  const condition = {
    type: newType,
    ...(hasRandom ? { random: "random(1, 6)" } : {}),
    operator: Object.hasOwn(operators, operator) ? operator : "=",
    ...(hasValue ? { value } : { LocationId: null }),
    ...data,
  };
  onChange(conditions.map((other, i) => (i === index ? condition : other)));
};

// Where an entity is and its status are two types of condition, which are chosen with the same fields
const ID_FIELDS = { thing: "ThingId", character: "CharacterId", location: "LocationId" };
/** The type of the entity, or null if the condition is not about the place or the status of one */
const getEntityType = ({ type }) => conditionTypes[type].statusOf ?? (["thing", "character"].includes(type) ? type : null);
const getEntityOperators = (entityType) => ({
  // the condition "location" is about where the main character is
  ...(entityType === "location" ? {} : conditionTypes[entityType].operators),
  ...conditionTypes[`${entityType}-status`].operators
});
const changeEntity = (index, data) => {
  const condition = conditions[index];
  if (!condition) return;
  const { operator = condition.operator } = data;
  if (Object.hasOwn(conditionTypes[condition.type].operators, operator)) {
    update(index, data);
    return;
  }
  // it must not keep the fields which only the old type has
  const entityType = getEntityType(condition);
  const isOnStatus = Object.hasOwn(conditionTypes[`${entityType}-status`].operators, operator);
  const idField = ID_FIELDS[entityType];
  const changed = {
    type: isOnStatus ? `${entityType}-status` : entityType,
    [idField]: condition[idField],
    operator,
    ...(isOnStatus ? { StatusId: null } : { LocationId: null })
  };
  onChange(conditions.map((other, i) => (i === index ? changed : other)));
};
const addOnLocation = () =>
  onChange([...conditions, { type: "location-status", LocationId: null, operator: "is", StatusId: null }]);
// Two types of condition, which are chosen in the same list: no operator is in both
const LIGHT_GROUPS = { light: "Where the main character is", "light-need": "Where this is, with or without a light" };
const changeLight = (index, operator) => {
  const type = Object.keys(LIGHT_GROUPS).find((name) => Object.hasOwn(conditionTypes[name].operators, operator));
  update(index, { type, operator });
};
const addOnLight = () => onChange([...conditions, { type: "light", operator: "is-dark" }]);
const addOnGiven = () => onChange([...conditions, { type: "given", operator: ">=", value: null }]);
const addOnThing = () => onChange([...conditions, { type: "thing", ThingId: null, operator: "in", LocationId: null }]);
const addOnCharacter = () =>
  onChange([...conditions, { type: "character", CharacterId: null, operator: "in", LocationId: null }]);
</script>

<div role="group" aria-label="only if">
  {#if conditions.length > 0 && !isOnConditions}
    <div class="small text-muted mb-1">only if {conditions.length > 1 ? "all of these are true" : ""}</div>
  {/if}
  {#each conditions as condition, index (index)}
    {const entityType = $derived(getEntityType(condition))}
    <div class="row gx-2" role="group" aria-label="only if {index + 1}">
      {#if entityType}
        <PlaceFields
          id="{id}-{index}"
          operators={getEntityOperators(entityType)}
          type={entityType}
          entityId={condition[ID_FIELDS[entityType]]}
          operator={condition.operator}
          isOnStatus={Boolean(conditionTypes[condition.type].statusOf)}
          LocationId={condition.LocationId}
          StatusId={condition.StatusId}
          {getStatusesOf}
          onChange={(data) => changeEntity(index, data)} />
      {:else if Object.hasOwn(LIGHT_GROUPS, condition.type)}
        <div class="col-11">
          <div class="form-floating mb-2">
            <select
              id="{id}-{index}-light"
              class="form-select"
              value={condition.operator}
              onchange={({ currentTarget }) => changeLight(index, currentTarget.value)}>
              {#each Object.entries(LIGHT_GROUPS) as [type, label] (type)}
                <optgroup {label}>
                  {#each Object.entries(conditionTypes[type].operators) as [operator, name] (operator)}
                    <option value={operator}>{name}</option>
                  {/each}
                </optgroup>
              {/each}
            </select>
            <label for="{id}-{index}-light">Light</label>
          </div>
        </div>
      {:else}
        <VariableFields
          id="{id}-{index}"
          operators={conditionTypes[condition.type].operators}
          automaticNames={getSelectableNames(condition)}
          automatic={isAutomatic(condition) ? condition.type : null}
          LocationId={condition.LocationId}
          random={condition.random}
          VariableId={condition.VariableId}
          operator={condition.operator}
          value={condition.value}
          onChange={(data) => changeVariable(index, data)} />
      {/if}
      <div class="col-1 d-flex align-items-center mb-2">
        <button
          type="button"
          class="btn btn-sm btn-outline-danger"
          aria-label="Remove"
          title="Remove"
          onclick={() => onChange(conditions.filter((_, i) => i !== index))}><i class="bi bi-x-lg" aria-hidden="true"></i></button>
      </div>
      {#if isFrequency(condition) && getExamples(condition)}
        <div class="col-12 small text-muted mb-2">True when it is {getExamples(condition).join(", ")}…</div>
      {/if}
    </div>
  {/each}
  {#if hasGiven}
    <button type="button" class="btn btn-sm btn-outline-primary mb-2 me-1" onclick={addOnGiven}>Add condition on the amount</button>
  {/if}
  <button type="button" class="btn btn-sm btn-outline-primary mb-2 me-1" onclick={addOnVariable}>Add condition on a variable</button>
  <button type="button" class="btn btn-sm btn-outline-primary mb-2 me-1" onclick={addOnThing}>Add condition on a thing</button>
  <button type="button" class="btn btn-sm btn-outline-primary mb-2 me-1" onclick={addOnCharacter}>Add condition on a character</button>
  <button type="button" class="btn btn-sm btn-outline-primary mb-2 me-1" onclick={addOnLocation}>Add condition on a location</button>
  <button type="button" class="btn btn-sm btn-outline-primary mb-2" onclick={addOnLight}>Add condition on the light</button>
  {#if conditions.length === 1 && isOnNumber(conditions[0])}
    <span class="small text-muted ms-2">For a range, add a second one: at least 5, and at most 10</span>
  {/if}
  {#if isOnConditions && conditions.length === 0}
    <div class="small text-danger mb-2">Add at least one condition</div>
  {:else if isOnConditions && conditions.some((condition) => isConditionValid(condition) && isByChance(condition))}
    <div class="small text-danger mb-2">
      These conditions cannot be random, because they would become true by chance. What happens can be random.
    </div>
  {:else if conditions.some(isRandom)}
    <div class="small text-muted mb-2">
      Each consequence has its own random number, also with the same conditions. To use the same one, choose
      <code>chance</code>: from 1 to {getChanceMax()}, new for each command.
    </div>
  {/if}
</div>
