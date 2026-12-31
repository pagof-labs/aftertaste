<script>
import { getContext } from "svelte";
import { findDirectionWord } from "./directions.js";
import { PENDING_CHANGES } from "./pending-changes.svelte.js";

// The label of a direction, which opens the location where its exit leads. It is disabled if there is no exit
let {
  name, // see directions.js
  label = name,
  statusId,
  locationId, // the one of the status
  locations = [],
  words = [],
  openEntity = (type, entity) => {}, // opens another entity in place of the location
} = $props();

const pendingChanges = getContext(PENDING_CHANGES);

// Including the inherited exits and the unsaved ones. A new location has no form until it is saved
const target = $derived.by(() => {
  const word = findDirectionWord(words, name);
  const id = word && pendingChanges.getDirection(statusId, word.id).locationId;
  return id ? locations.find((location) => location.id === id) : undefined;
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
</style>

<button
  type="button"
  class="direction-button btn {target ? 'btn-info' : 'btn-outline-secondary'}"
  disabled={!target}
  title={target && `Open ${target.name}`}
  onclick={open}>{label}</button
>
