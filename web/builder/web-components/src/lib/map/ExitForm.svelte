<script>
import { untrack } from "svelte";
import * as preferences from "../../../../../common/preferences.js";
import { saveChanges } from "../../../../core/entities/entity-utils.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import DirectionForm from "../edit/DirectionForm.svelte";
import InheritanceBadge from "../edit/InheritanceBadge.svelte";
import { createPendingChanges } from "../edit/pending-changes.svelte.js";
import { chooseStatus, findReplacedExit } from "./exit-form-model.js";
import { tooltip } from "./tooltip.js";

// The location and the direction never change: another exit has another form
let {
  location, // see story-map.js
  direction,
  locations = [],
  locationStatuses = [],
  directions = [],
  words = [],
  close = () => {},
  goTo = (id) => {}, // shows a location on the map, and closes the form
} = $props();

const pendingChanges = createPendingChanges("location");

const verbs = $derived(words.filter(({ type }) => type === "_d_action"));
const directionId = $derived(words.find(({ type, text }) => type === "direction" && text === direction)?.id);
const locationId = $derived(Number(location.id));

const getSaved = (statusId) => pendingChanges.getSavedDirection(statusId, directionId);
const hasExit = (statusId) => Boolean(getSaved(statusId).locationId);

let chosenId = $state(untrack(() => chooseStatus(location.statuses, hasExit)));
// the statuses can change while the form is open
const statusId = $derived(location.statuses.some(({ id }) => id === chosenId) ? chosenId : location.statuses[0]?.id);
const saved = $derived(getSaved(statusId));
const savedTargetId = $derived(saved.locationId);
const value = $derived(pendingChanges.getDirection(statusId, directionId));

const withReverse = preferences.get("builder.auto-save-reverse-directions", true);

const getName = (id) => [...pendingChanges.newLocations, ...locations].find((row) => row.id === id)?.name;

const getStatusText = ({ id, label }) => {
  const { locationId: target, state } = pendingChanges.getDirection(id, directionId);
  if (state === "negated") return `${label}: no exit`;
  if (!target) return label;
  return `${label} → ${getName(target)}${state === "inherited" ? " (inherited)" : ""}`;
};

const warnings = $derived.by(() => {
  if (!withReverse) return [];
  const texts = location.statuses
    .filter(({ id }) => pendingChanges.isDirectionChanged(id, directionId))
    .filter(({ id }) => {
      // the way back does not change if only the feedback does: see setDirection in directions.js
      const current = pendingChanges.getDirection(id, directionId);
      const { locationId, verbId, feedback } = getSaved(id);
      return current.locationId !== locationId || current.verbId !== verbId || current.feedback === feedback;
    })
    .map(({ id }) => {
      const to = pendingChanges.getDirection(id, directionId).locationId;
      return findReplacedExit(
        { from: locationId, direction, to },
        { locations, locationStatuses, directions, words }
      );
    })
    .filter((exit) => exit)
    .map((exit) => `The way back replaces ${getName(exit.from)} → ${exit.direction}, which leads to ${getName(exit.to)}`);
  return [...new Set(texts)];
});

const change = (locationId, verbId, negated, feedback) =>
  pendingChanges.setDirection(statusId, directionId, Number(locationId) || null, Number(verbId) || null, negated, feedback);

let isSaving = $state(false);

async function save() {
  if (isSaving || !pendingChanges.isDirty || !pendingChanges.isValid) return;
  isSaving = true;
  const { folder } = locations.find(({ id }) => id === locationId);
  const isDone = await saveChanges(
    pendingChanges.getOperations({ withReverse, folder: folder ?? "" }),
    "Failed to save the exit"
  );
  isSaving = false;
  if (isDone) close();
}

// Without its own exit the status would have the one which it inherits
function remove() {
  change(null, null, Boolean(saved.inherited));
  return save();
}

function restore() {
  change(null, null);
  return save();
}
</script>

<style>
.exit-form {
  width: 340px;
}
</style>

<div
  class="exit-form nodrag nopan nowheel bg-dark text-light border rounded shadow p-2"
  role="dialog"
  aria-label="{location.name} {direction}"
>
  <div class="d-flex align-items-center mb-2 px-1">
    <strong class="text-truncate">{location.name} → {direction}</strong>
    <span class="ms-2 me-auto"><InheritanceBadge state={value.state} noun="{direction} exit" /></span>
    <button type="button" class="btn-close btn-sm ms-2" aria-label="Close" onclick={close}></button>
  </div>
  {#if statusId && directionId}
    {#if location.statuses.length > 1}
      <div class="form-floating mb-2 px-1">
        <select
          class="form-select"
          id="exitStatus"
          value={statusId}
          onchange={({ target }) => (chosenId = Number(target.value))}
        >
          {#each location.statuses as status (status.id)}
            <option value={status.id}>{getStatusText(status)}</option>
          {/each}
        </select>
        <label for="exitStatus" class="ms-1">Status</label>
      </div>
    {/if}
    {#key statusId}
      <ReadOnlyWhileLive>
      <DirectionForm
        directionName="map"
        locationId={value.locationId ? String(value.locationId) : ""}
        verbId={value.verbId ? String(value.verbId) : ""}
        feedback={value.feedback}
        canHaveFeedback={pendingChanges.canDirectionHaveFeedback(value.locationId, value.verbId)}
        state={value.state}
        inherited={value.inherited}
        isError={Boolean(value.verbId && !value.locationId)}
        {locations}
        newLocations={pendingChanges.newLocations}
        {verbs}
        onCreateLocation={pendingChanges.createLocation}
        onRenameLocation={pendingChanges.renameLocation}
        onChange={change}
        onConfirmName={save}
      />
      </ReadOnlyWhileLive>
    {/key}
    {#each warnings as warning (warning)}
      <div class="small text-warning mt-2 px-1" role="alert">
        <i class="bi bi-exclamation-triangle me-1" aria-hidden="true"></i>{warning}
      </div>
    {/each}
    <div class="d-flex justify-content-end gap-2 mt-2 px-1">
      {#if savedTargetId}
        <button
          type="button"
          class="btn btn-sm btn-info me-auto"
          {@attach tooltip(`Show ${getName(savedTargetId)} on the map`)}
          disabled={isSaving || pendingChanges.isDirty}
          onclick={() => goTo(String(savedTargetId))}><i class="bi bi-crosshair me-1" aria-hidden="true"></i>Go to</button
        >
      {/if}
      {#if !liveMode.isOn}
      {#if saved.inherited && saved.state !== "inherited"}
        <button type="button" class="btn btn-sm btn-outline-secondary" disabled={isSaving} onclick={restore}
          >Restore inherited</button
        >
      {/if}
      {#if savedTargetId || saved.verbId || (saved.feedback && saved.state !== "negated")}
        <button type="button" class="btn btn-sm btn-outline-danger" disabled={isSaving} onclick={remove}>Remove</button>
      {/if}
      <button
        type="button"
        class="btn btn-sm btn-primary"
        disabled={isSaving || !pendingChanges.isDirty || !pendingChanges.isValid}
        onclick={save}>Save</button
      >
      {/if}
    </div>
  {:else}
    <div class="small text-muted px-1">This location has no statuses: add one in its form.</div>
  {/if}
</div>
