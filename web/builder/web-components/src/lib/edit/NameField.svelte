<script module>
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { isSameName, normalizeName } from "../../../../../../aftertaste/brew/engine/utils/entity-names.js";

/**
 * What is wrong with the name of a thing, a location or a character, or an empty string. A name which did not change is right
 * @param {"thing" | "location" | "character"} type
 * @param {string} name
 * @param {{ id?: number, name?: string } | null} entity - As it is saved
 */
export function getNameError(type, name, entity) {
  if (!normalizeName(name) || name === (entity?.name ?? "")) return "";
  const isTaken = (dataMap.get(type) ?? []).some((other) => other.id !== entity?.id && isSameName(other.name, name));
  return isTaken ? `A ${type} with this name already exists: choose another one` : "";
}
</script>

<script>
// The name of a thing, a location or a character
let {
  type,
  entity = null,
  value = $bindable(""),
  disabled = false
} = $props();

const id = $derived(`${type}Name`);
const error = $derived(getNameError(type, value, entity));
</script>

<div class="form-floating mb-2">
  <input
    type="text"
    class={["form-control", { "is-invalid": error }]}
    {id}
    bind:value
    {disabled}
    aria-describedby={error ? `${id}Error` : undefined}
    placeholder="{type} name">
  <label for={id}>Unique name</label>
  {#if error}
    <div class="invalid-feedback" id="{id}Error">{error}</div>
  {/if}
</div>
