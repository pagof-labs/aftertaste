<script>
import InheritanceBadge from "./InheritanceBadge.svelte";
import SelectWithNew from "./SelectWithNew.svelte";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { getHiddenLocationIds } from "../../../../../../aftertaste/brew/engine/adb/containers.js";

// The choice of the list which is not a location
const NO_EXIT = "no-exit";

let {
  directionName = "",
  locationId = "",
  verbId = "",
  state: entryState = "own", // see EntryState in pending-changes.svelte.js
  inherited = null, // { locationId, verbId } of the initial status, also if they are not used
  locations = [],
  newLocations = [], // not saved yet, with a temporary id
  verbs = [],
  onCreateLocation = () => {},
  onRenameLocation = () => {},
  onChange = () => {}, // with the ids, and whether the direction is negated. Without ids it is the inherited one
  onConfirmName = () => {}, // when the user presses Enter in the name of a new location
  isError = false
} = $props();

// Filter out the inventories and the contents of the things
const hiddenIds = $derived(getHiddenLocationIds(dataMap.get("character"), dataMap.get("thing")));
let availableLocations = $derived(
  locations.filter(({ id }) => !hiddenIds.has(id))
);

// Filter to only show "primary" verbs (not referencing a Canonical word)
// Primary words have CanonicalId === id, while words referencing another canonical have CanonicalId !== id
let primaryVerbs = $derived(
  verbs.filter(verb => verb.CanonicalId === verb.id)
);

const isInherited = $derived(entryState === "inherited");
const isNegated = $derived(entryState === "negated");
// The value of the list: the empty one is the inherited location, if there is one
const selected = $derived(isNegated ? NO_EXIT : isInherited ? "" : locationId);

const getName = (id) => {
  const location = [...newLocations, ...locations].find((other) => String(other.id) === String(id));
  return location?.name || `Location ${id}`;
};

const selectLocation = (id) => {
  if (id === NO_EXIT) onChange("", "", true);
  else if (id === "" && inherited) onChange("", "");
  else onChange(id, verbId);
};

const handleVerbChange = (e) => {
  // of an inherited direction this copies the location too
  onChange(locationId, e.target.value || "");
};
</script>

<div class="container-fluid">
  {#if entryState !== "own"}
    <div class="mb-1 text-center"><InheritanceBadge state={entryState} /></div>
  {/if}
  <div class="row">
    <div class="col-6 px-1">
      <div class="form-floating">
        <SelectWithNew
          id="directionLocation_{directionName}"
          label="Location"
          noun="location"
          value={selected}
          currentId={locationId}
          newEntities={newLocations}
          onSelect={selectLocation}
          onCreate={onCreateLocation}
          onRename={onRenameLocation}
          {onConfirmName}
          selectClass={{ "is-invalid": isError, "opacity-50": isInherited || isNegated }}
          aria-label="Target location">
          {#snippet before()}
            <option value="">{inherited ? `${getName(inherited.locationId)} (inherited)` : ""}</option>
            {#if inherited || isNegated}
              <option value={NO_EXIT}>No exit</option>
            {/if}
          {/snippet}
          {#each availableLocations as location}
            <option value={String(location.id)}>{location.name || `Location ${location.id}`}</option>
          {/each}
        </SelectWithNew>
        {#if isError}
          <div class="invalid-feedback">
            Location is required
          </div>
        {/if}
      </div>
    </div>
    <div class="col-6 px-1">
      <div class="form-floating">
        <select 
          class={["form-select", (isInherited || isNegated) && "opacity-50"]}
          disabled={isNegated}
          id="directionVerb_{directionName}"
          value={verbId}
          onchange={handleVerbChange}
          aria-label="Verb">
          <option value=""></option>
          {#each primaryVerbs as verb}
            <option value={String(verb.id)}>{verb.text || `Verb ${verb.id}`}</option>
          {/each}
        </select>
        <label for="directionVerb_{directionName}">Verb</label>
      </div>
    </div>
  </div>
</div>
