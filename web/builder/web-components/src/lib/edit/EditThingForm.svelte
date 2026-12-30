<svelte:options customElement="{{
  tag: "bwc-edit-thing-form",
  shadow: "none"
}}" />

<script>
import { getHiddenLocationIds, isInside } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { saveChanges } from "../../../../core/entities/entity-utils.js";
import { setContext, tick } from "svelte";
import { hideEditModal } from "../utils.js";
import { setupModalReset, createDraft, createStatusEqualityChecker, isUnsavedStatusId, getStatusLabelError, getStatusOperations } from "./form-utils.js";
import { createPendingChanges, PENDING_CHANGES } from "./pending-changes.svelte.js";
import AddStatusButton from "./AddStatusButton.svelte";
import BuilderNotesField from "./BuilderNotesField.svelte";
import EditFormHeader from "./EditFormHeader.svelte";
import EditThingStatus from "./EditThingStatus.svelte";
import EntityLinks from "./EntityLinks.svelte";
import { getWordsOfEntity } from './word-synonyms.js';
import NameField, { getNameError } from "./NameField.svelte";

let {
  entity = null,
  locations = [],
  thingStatuses = [],
  words = [],
  openEntity = (type, entity) => {} // opens another entity in place of this one
} = $props();

let thingName = $state("");
let thingVisible = $state(false);
let thingTakeable = $state(false);
let thingDroppable = $state(false);
let thingPlural = $state(false);
let thingContainer = $state(""); // the preposition, or empty if it is not a container
let thingFolder = $state("");
let thingNotes = $state("");
let thingLocationId = $state("");
let thingStatusId = $state("");
let localThingStatuses = $state([]);
let initialStatus = $state(null);
let lastEntityId = $state(null);

// Unsaved possibilities and consequences, edited by the forms nested in the statuses
const pendingChanges = createPendingChanges('thing', () => localThingStatuses);
setContext(PENDING_CHANGES, pendingChanges);

// Detect if this is a new thing (not yet saved)
const isNewThing = $derived(!entity || !entity.id || entity.id === null);

// Track the thing ID we're working with (may be different from entity.id if entity prop hasn't updated)
let currentThingId = $state(null);

// Helper function to deep compare thingStatuses arrays
const thingStatusesEqual = createStatusEqualityChecker(['label', 'description', 'contents']);

const resetState = () => {
  lastEntityId = null;
  currentThingId = null;
  thingName = "";
  thingVisible = false;
  thingTakeable = false;
  thingDroppable = false;
  thingPlural = false;
  thingContainer = "";
  thingFolder = "";
  thingNotes = "";
  thingLocationId = "";
  thingStatusId = "";
  localThingStatuses = [];
  initialStatus = null;
  pendingChanges.reset();
};

// Reset all state when modal closes
$effect(() => setupModalReset(resetState));

$effect(() => {
  if (entity) {
    const entityChanged = lastEntityId !== entity.id;
    
    thingName = entity.name || "";
    thingVisible = entity.visible ?? false;
    thingTakeable = entity.takeable ?? false;
    thingDroppable = entity.droppable ?? false;
    thingPlural = entity.plural ?? false;
    thingContainer = entity.container || "";
    thingFolder = entity.folder || "";
    thingNotes = entity.builder_notes || "";
    thingLocationId = entity.LocationId ? String(entity.LocationId) : "";
    thingStatusId = entity.StatusId ? String(entity.StatusId) : "";
    
    // Set defaults for new things created from tree view (on initial load)
    // Check this before updating lastEntityId to catch the first render
    if (lastEntityId === null && !entity.id && entity.folder && entity.folder.trim() !== "") {
      thingVisible = true;
      thingTakeable = true;
      thingDroppable = true;
      
      // Find first location in the same folder, unless it was added from the form of its location
      const hiddenIds = getHiddenLocationIds(dataMap.get("character"), dataMap.get("thing"));
      const locationsInFolder = (locations || []).filter(loc => loc.folder === entity.folder && !hiddenIds.has(loc.id));
      if (!entity.LocationId && locationsInFolder.length > 0) {
        thingLocationId = String(locationsInFolder[0].id);
      }
      // Update lastEntityId to prevent re-applying defaults on subsequent renders
      lastEntityId = entity.id;
    }
    
    // Only reset localThingStatuses when entity changes (same pattern as EditLocationForm)
    // Don't reset when thingStatuses prop changes - preserve local edits
    if (entityChanged) {
      pendingChanges.reset();
      lastEntityId = entity.id;
      
      // Update currentThingId when entity.id changes
      if (entity.id) {
        currentThingId = entity.id;
      }
      // Filter thingStatuses by the thing's id and create local copy
      const statusesForThisThing = (thingStatuses || []).filter(s => s.ThingId === entity.id);
      localThingStatuses = statusesForThisThing.slice();
      initialStatus = localThingStatuses.find(s => s.label === "initial");
    }
    // When thingStatuses prop updates but entity hasn't changed, don't reset localThingStatuses
    // This preserves user edits (same pattern as EditLocationForm)
  } else {
    // Clear the previous entity when in add mode (entity is null)
    resetState();
  }
});

let dirty = $derived(
  entity 
    ? (
      pendingChanges.isDirty ||
      thingName !== (entity.name || "") ||
      thingVisible !== (entity.visible ?? false) ||
      thingTakeable !== (entity.takeable ?? false) ||
      thingDroppable !== (entity.droppable ?? false) ||
      thingPlural !== (entity.plural ?? false) ||
      thingContainer !== (entity.container || "") ||
      thingNotes !== (entity.builder_notes || "") ||
      thingFolder !== (entity.folder || "") ||
      thingLocationId !== (entity.LocationId ? String(entity.LocationId) : "") ||
      thingStatusId !== (entity.StatusId ? String(entity.StatusId) : "") ||
      !thingStatusesEqual(
        localThingStatuses,
        (thingStatuses || []).filter(s => s.ThingId === entity.id)
      )
    )
    : (
      thingName.trim() !== ""
    )
);

// Filter thingStatuses by the thing's id
let thingStatusesForThing = $derived.by(() => {
  // Use currentThingId if entity.id is null (for new things that were just saved)
  const thingId = entity?.id || currentThingId;
  return thingId
    ? localThingStatuses.filter(status => status.ThingId === thingId)
    : [];
});

// Marshal thing statuses to only serializable fields (prevent non-serializable data from going over IPC)
let marshaledThingStatuses = $derived(
  thingStatusesForThing.map(s => ({
    id: s.id, // negative if it is not saved yet
    label: s.label || "",
    description: s.description || "",
    contents: s.contents || null,
    ThingId: s.ThingId
  }))
);


const things = $derived(dataMap.get("thing") ?? []);
const contents = $derived(entity?.ContentsId ? things.filter(({ LocationId }) => LocationId === entity.ContentsId) : []);
// A thing cannot be inside itself
const availableLocations = $derived(entity?.id ? locations.filter(({ id }) => !isInside(id, entity, things)) : locations);
// The thing which contains this one, if any
const outerThing = $derived(things.find(({ ContentsId }) => ContentsId && String(ContentsId) === thingLocationId));

// The built-in verb of the containers does not work if the author uses its word for something else
const isPutTaken = $derived.by(() => {
  const puts = words.filter(({ text }) => text === "put");
  return puts.length > 0 && !puts.some(({ id, CanonicalId, type }) => type === "_2_action" && id === CanonicalId);
});

let modifiedEntity = $derived({
  ...(entity || {}),
  name: thingName,
  visible: thingVisible,
  takeable: thingTakeable,
  droppable: thingDroppable,
  plural: thingPlural,
  container: thingContainer || null,
  folder: thingFolder,
  builder_notes: thingNotes,
  LocationId: thingLocationId ? Number(thingLocationId) : null,
  StatusId: thingStatusId ? Number(thingStatusId) : null
});

// An unsaved status without a proper label cannot be saved
let isValid = $derived(
  !getNameError("thing", thingName, entity) &&
  thingName.trim() !== "" &&
  pendingChanges.isValid &&
  thingStatusesForThing.every(s => !getStatusLabelError(s, thingStatusesForThing))
);

const handleSave = async (close) => {
  if (!dirty || !isValid || !modifiedEntity) return;
  const savedStatuses = (thingStatuses || []).filter(s => entity?.id && s.ThingId === entity.id);
  const saved = await saveChanges([
    { action: "save", type: "thing", data: modifiedEntity },
    ...pendingChanges.getNewEntityOperations(),
    ...getStatusOperations("thing-status", savedStatuses, marshaledThingStatuses),
    ...pendingChanges.getOperations()
  ]);
  if (!saved) return;
  if (close) {
    hideEditModal();
    return;
  }
  // Wait for the saved entity prop: if it was a draft, it now has an id
  await tick();
  reloadThingStatuses();
  pendingChanges.commit();
};

// Replace the local statuses with the saved ones, which have ids and normalized fields
const reloadThingStatuses = () => {
  const savedStatuses = (dataMap.get('thing-status') || []).filter(s => s.ThingId === entity?.id);
  localThingStatuses = savedStatuses.slice();
  initialStatus = savedStatuses.find(s => s.label === "initial");
};

const handleStatusUpdate = (index, updatedStatus) => {
  const statusToUpdate = thingStatusesForThing[index];
  if (!statusToUpdate) return;
  
  const thingId = entity?.id || currentThingId;
  localThingStatuses = localThingStatuses.map(s => {
    if (s.id === statusToUpdate.id && s.ThingId === thingId) {
      return { ...updatedStatus, ThingId: thingId };
    }
    return s;
  });
  initialStatus = localThingStatuses.find(s => s.label === "initial");
};

const handleStatusDelete = (index) => {
  const statusToDelete = thingStatusesForThing[index];
  if (!statusToDelete) return;
  pendingChanges.discardStatus(statusToDelete.id);
  
  const thingId = entity?.id || currentThingId;
  localThingStatuses = localThingStatuses.filter(s => !(s.id === statusToDelete.id && s.ThingId === thingId));
};

// Adds a status: a copy of another one, or an empty one if sourceId is null
const handleStatusAdd = (sourceId) => {
  if (isNewThing) return; // Don't allow adding statuses until thing is saved
  const source = localThingStatuses.find(s => s.id === sourceId);
  const id = pendingChanges.createStatusId();
  if (source) pendingChanges.cloneStatus(source.id, id);
  localThingStatuses = [...localThingStatuses, {
    description: "",
    ...source,
    id,
    label: "",
    ThingId: entity?.id || currentThingId
  }];
};
</script>

<div class="container-fluid bwc-edit-form">
  <div class="row pt-2">
    <EditFormHeader 
        {entity}
        type="thing"
        isDirty={dirty}
        isValid={isValid}
        onSave={handleSave}>
    </EditFormHeader>
    <div class="col-4 px-0">
        <div class="container-fluid">
            <div class="row">
                <div class="col-12">
                    <div class="d-flex justify-content-between align-items-center">
                        <h6>Thing</h6>
                    </div>
                </div>
                <ReadOnlyWhileLive>
                <div class="col-6 pe-1">
                    <NameField type="thing" {entity} bind:value={thingName} />
                </div>
                <div class="col-6 ps-1">
                    <div class="form-check mb-3">
                        <input 
                            class="form-check-input" 
                            type="checkbox" 
                            id="thingPlural" 
                            bind:checked={thingPlural}>
                        <label class="form-check-label" for="thingPlural">
                            Plural
                        </label>
                    </div>
                </div>
                <div class="col-6 pe-1">
                    <div class="form-floating mb-2">
                        <select 
                            class="form-select" 
                            id="thingLocation" 
                            bind:value={thingLocationId}
                            aria-label="Thing location">
                            {#each availableLocations as location}
                                <option value={String(location.id)}>{location.name}</option>
                            {/each}
                        </select>
                        <label for="thingLocation">Location</label>
                    </div>
                </div>
                <div class="col-6 ps-1">
                    <div class="form-floating mb-2">
                        <select 
                            class="form-select" 
                            id="thingStatusId" 
                            bind:value={thingStatusId}
                            disabled={isNewThing}
                            aria-label="Thing status">
                            {#each thingStatusesForThing.filter(s => !isUnsavedStatusId(s.id)) as status}
                                <option value={String(status.id)}>{status.label || `Status ${status.id}`}</option>
                            {/each}
                        </select>
                        <label for="thingStatusId">Status</label>
                    </div>
                </div>
                <div class="col-4 pe-1">
                    <div class="form-check mb-3">
                        <input 
                            class="form-check-input" 
                            type="checkbox" 
                            id="thingVisible" 
                            bind:checked={thingVisible}>
                        <label class="form-check-label" for="thingVisible">
                            Visible
                        </label>
                    </div>
                </div>
                <div class="col-4 px-1">
                    <div class="form-check mb-3">
                        <input 
                            class="form-check-input" 
                            type="checkbox" 
                            id="thingTakeable" 
                            bind:checked={thingTakeable}>
                        <label class="form-check-label" for="thingTakeable">
                            Takeable
                        </label>
                    </div>
                </div>
                <div class="col-4 ps-1">
                    <div class="form-check mb-3">
                        <input 
                            class="form-check-input" 
                            type="checkbox" 
                            id="thingDroppable" 
                            bind:checked={thingDroppable}>
                        <label class="form-check-label" for="thingDroppable">
                            Droppable
                        </label>
                    </div>
                </div>
                <div class="col-12">
                    <div class="form-floating mb-2">
                        <select
                            class="form-select"
                            id="thingContainer"
                            bind:value={thingContainer}
                            aria-describedby={isPutTaken && thingContainer ? "thingContainerHelp" : undefined}>
                            <option value="" disabled={contents.length > 0}>No{contents.length > 0 ? " (it is not empty)" : ""}</option>
                            <option value="in">Things go in it</option>
                            <option value="on">Things go on it</option>
                        </select>
                        <label for="thingContainer">Container</label>
                        {#if isPutTaken && thingContainer}
                            <div class="form-text text-warning" id="thingContainerHelp">
                                This story uses the word "put" for something else, so the player cannot type "put lamp {thingContainer} {thingName || "it"}".
                                To change this, make "put" a verb with two names, which is not a synonym.
                            </div>
                        {/if}
                    </div>
                </div>
                <div class="col-12">
                    <div class="form-floating mb-2">
                        <input 
                        type="text" 
                        class="form-control" 
                        id="thingFolder" 
                        bind:value={thingFolder}
                        placeholder="Folder">
                        <label for="thingFolder">Folder</label>
                    </div>
                </div>
                <BuilderNotesField id="thingNotes" bind:value={thingNotes} />
                </ReadOnlyWhileLive>
                {#if !isNewThing}
                <!-- the one which is selected, also if it is not saved yet -->
                {#if outerThing}
                <EntityLinks title={outerThing.container === "on" ? "On" : "Inside"} label="Container of this thing" type="thing" entities={[outerThing]} {openEntity} />
                {:else}
                <EntityLinks title="Location" label="Location of this thing" type="location" entities={locations.filter(({ id }) => String(id) === thingLocationId)} {openEntity} />
                {/if}
                {#if entity.ContentsId && thingContainer}
                <EntityLinks title="Contents" emptyText="Empty" label="Contents of this thing" type="thing" entities={contents} draft={createDraft("thing", { LocationId: entity.ContentsId, folder: entity.folder })} {openEntity} />
                {/if}
                <EntityLinks title="Words" label="Words of this thing" type="word" entities={getWordsOfEntity("thing", entity, words)} {openEntity} />
                {/if}
            </div>
        </div>
    </div>
    <div class="col-8 px-0">
        <div class="container-fluid">
            <div class="row">
                <div class="col-12">
                    <div class="d-flex justify-content-between align-items-center">
                        <h6>Statuses</h6>
                    </div>
                    {#each thingStatusesForThing as status, index}
                        <EditThingStatus 
                            status={status}
                            container={thingContainer}
                            {initialStatus}
                            {words}
                            onUpdate={(updatedStatus) => handleStatusUpdate(index, updatedStatus)}
                            isCurrent={String(status.id) === thingStatusId}
                            labelError={getStatusLabelError(status, thingStatusesForThing)}
                            onDelete={() => handleStatusDelete(index)}
                        />
                    {:else}
                        <div class="alert alert-info">
                            <small>{isNewThing ? "The new thing will be created with an 'initial' status" : "No statuses yet."}</small>
                        </div>
                    {/each}
                    {#if !isNewThing && !liveMode.isOn}
                    {#key entity?.id}
                        <AddStatusButton statuses={thingStatusesForThing} onAdd={handleStatusAdd} />
                    {/key}
                    {/if}
                </div>
            </div>
        </div>
    </div>
  </div>
</div>

