<script>
import { getContext } from "svelte";
import { tooltip } from "../map/tooltip.js";
import { DIRECTION_MAP, findDirectionWord } from "./directions.js";
import { PENDING_CHANGES } from "./pending-changes.svelte.js";

// The label of a direction, or its arrow, which opens the location where its exit leads. It is disabled if there is no exit
let {
  name, // see directions.js
  label = name,
  icon = "", // the class of the arrow, shown instead of the label. It needs a "-fill" version
  statusId,
  locationId, // the one of the status
  locations = [],
  words = [],
  openEntity = (type, entity) => {}, // opens another entity in place of the location
} = $props();

const TOOLTIP_DELAY = 100; // ms: short, to read many directions

const pendingChanges = getContext(PENDING_CHANGES);

// Including the inherited exits and the unsaved ones. A new location has no form until it is saved
const target = $derived.by(() => {
  const word = findDirectionWord(words, name);
  const id = word && pendingChanges.getDirection(statusId, word.id).locationId;
  return id ? locations.find((location) => location.id === id) : undefined;
});

const title = $derived.by(() => {
  const text = DIRECTION_MAP[name];
  const direction = text[0].toUpperCase() + text.slice(1);
  return target ? `${direction}: ${target.name}` : direction;
});

const open = () => {
  if (target.id !== locationId) openEntity("location", target); // an exit can lead to its own location, already open
};
</script>

<style>
/* Smaller than btn-sm, and as large as the longest label */
.direction-button {
  --bs-btn-padding-x: 0;
  --bs-btn-padding-y: 0.05rem;
  --bs-btn-font-size: 0.7rem;
  /* also without an exit it is a label */
  --bs-btn-disabled-color: var(--bs-secondary-color);
  --bs-btn-disabled-opacity: 1;
  width: 3.25rem;
}

/* It fills its cell of the compass */
.direction-arrow {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: var(--bs-info);
  font-size: 0.8rem;
  line-height: 1;
}
.direction-arrow:focus-visible {
  outline: none; /* the filled icon shows the focus */
}
.direction-arrow:disabled {
  color: var(--bs-secondary-color);
  opacity: 0.35;
  pointer-events: none; /* the element around it has the tooltip and the clicks */
}
.direction-arrow .bi {
  display: flex;
}
.direction-arrow:not(:hover, :focus-visible) .filled,
.direction-arrow:is(:hover, :focus-visible) .outlined {
  display: none;
}
</style>

<!-- a disabled button does not receive the mouse: the element around it does -->
{#if icon}
<span class="d-flex w-100" {@attach tooltip(title, { delay: TOOLTIP_DELAY })}>
<button
  type="button"
  class="direction-arrow"
  disabled={!target}
  aria-label={title}
  onclick={open}><i class="outlined bi {icon}" aria-hidden="true"></i><i class="filled bi {icon}-fill" aria-hidden="true"></i></button
></span>
{:else}
<span class="d-inline-block" {@attach tooltip(title, { delay: TOOLTIP_DELAY })}>
<!-- aria-description is allowed on every element since ARIA 1.3, which Svelte does not know yet -->
<!-- svelte-ignore a11y_role_supports_aria_props_implicit -->
<button
  type="button"
  class="direction-button btn {target ? 'btn-info' : 'btn-outline-secondary'}"
  disabled={!target}
  aria-description={title}
  onclick={open}>{label}</button
></span>
{/if}
