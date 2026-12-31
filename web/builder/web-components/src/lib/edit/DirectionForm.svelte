<script>
import SelectWithNew from "./SelectWithNew.svelte";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { getHiddenLocationIds } from "../../../../../../aftertaste/brew/engine/adb/containers.js";

// The choice of the list which is not a location
const NO_EXIT = "no-exit";

let {
  directionName = "",
  locationId = "",
  verbId = "",
  feedback = "",
  canHaveFeedback = true, // false if the player can always go there: see exits.js
  state: entryState = "own", // see EntryState in pending-changes.svelte.js
  inherited = null, // { locationId, verbId, feedback } of the initial status, also if they are not used
  locations = [],
  newLocations = [], // not saved yet, with a temporary id
  verbs = [],
  onCreateLocation = () => {},
  onRenameLocation = () => {},
  onChange = () => {}, // (locationId, verbId, negated, feedback). Without any of them it is the inherited one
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
// also if the status has only a feedback, instead of the inherited exit
const isNegated = $derived(entryState === "negated" || (entryState === "overrides" && !locationId && !verbId));
// The value of the list: the empty one is the inherited location, if there is one
const selected = $derived(isNegated ? NO_EXIT : isInherited ? "" : locationId);

const getName = (id) => {
  const location = [...newLocations, ...locations].find((other) => String(other.id) === String(id));
  return location?.name || `Location ${id}`;
};

const selectLocation = (id) => {
  if (id === NO_EXIT) onChange("", "", true, isInherited ? "" : feedback);
  else if (id === "" && inherited) onChange("", "", false, "");
  else onChange(id, verbId, false, feedback);
};

const handleVerbChange = (e) => {
  // of an inherited direction this copies the location too
  onChange(locationId, e.target.value || "", false, feedback);
};

const handleFeedbackChange = (e) => {
  // without a location it must stay negated, or an empty text would be replaced by the inherited one
  const negated = !locationId && !verbId && Boolean(inherited || isNegated);
  onChange(locationId, verbId, negated, e.currentTarget.value);
};
</script>

<div class="container-fluid">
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
            <option value="">{inherited ? `${inherited.locationId ? getName(inherited.locationId) : "No exit"} (inherited)` : ""}</option>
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
    <div class="col-12 px-1 mt-1">
      <div class="form-floating">
        <input
          type="text"
          class={["form-control", isInherited && "opacity-50"]}
          disabled={!canHaveFeedback}
          id="directionFeedback_{directionName}"
          value={feedback}
          oninput={handleFeedbackChange}
          title={canHaveFeedback ? "What the game says if the player cannot go there, or does not use the verb" : "Only without a location, or with a verb"}
          placeholder="Feedback"
          autocomplete="off" />
        <label for="directionFeedback_{directionName}">Feedback</label>
      </div>
    </div>
  </div>
</div>
