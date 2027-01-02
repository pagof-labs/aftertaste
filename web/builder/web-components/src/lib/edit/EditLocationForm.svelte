<svelte:options customElement="{{
  tag: "bwc-edit-location-form",
  shadow: "none"
}}" />

<script>
import { liveMode } from "../../../../core/live-mode.svelte.js";
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import * as preferences from "../../../../../common/preferences.js";
import PictureFilter from "./PictureFilter.svelte";
import { getStatusImageName } from "../../../../../../aftertaste/brew/engine/utils/image-names.js";
import { mainAPI } from "../../../../../main/main-worker.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { saveChanges } from "../../../../core/entities/entity-utils.js";
import { setContext, tick } from "svelte";
import { getHiddenLocationIds } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
import { hideEditModal, setEditModalSize } from "../utils.js";
import { setupModalReset, createDraft, createStatusEqualityChecker, isUnsavedStatusId, getStatusLabelError, getStatusOperations } from "./form-utils.js";
import { createPendingChanges, PENDING_CHANGES } from "./pending-changes.svelte.js";
import AddStatusButton from "./AddStatusButton.svelte";
import BuilderNotesField from "./BuilderNotesField.svelte";
import EditFormHeader from "./EditFormHeader.svelte";
import EditLocationStatus from "./EditLocationStatus.svelte";
import EntityLinks from "./EntityLinks.svelte";
import NameField, { getNameError } from "./NameField.svelte";
import { getWordsOfEntity } from './word-synonyms.js';

let {
  entity = null,
  locationStatuses = [],
  textGroups = [],
  locations = [],
  things = [],
  characters = [],
  words = [],
  openEntity = (type, entity) => {} // opens another entity in place of this one
} = $props();

let locationName = $state("");
let locationFolder = $state("");
let locationProtected = $state(false);
let locationNotes = $state("");
let locationStatusId = $state("");
let localLocationStatuses = $state([]);
let initialStatus = $state(null);
let lastEntityId = $state(null);
// Last unsaved entity loaded into the form. Deliberately not $state: the effect that reads it also writes it
let lastNewEntity = null;

// Unsaved directions, images, possibilities and consequences, edited by the forms nested in the statuses
const pendingChanges = createPendingChanges('location', () => localLocationStatuses);
setContext(PENDING_CHANGES, pendingChanges);

// Detect if this is a new location (not yet saved)
const isNewLocation = $derived(!entity || !entity.id || entity.id === null);

// Whether an entity is in this location when the game starts, as it is saved, or in the game which is shown
const isHere = ({ LocationId }) => LocationId === entity?.id;

// Where the things and the characters added from this form are
const place = $derived({ LocationId: entity?.id, folder: entity?.folder });

// Helper function to deep compare locationStatuses arrays
const locationStatusesEqual = createStatusEqualityChecker(['label', 'description', 'TransitionId', 'FinaleId', 'noImage', 'darkDescription'], ['dark']);

// Reset all state when modal closes
$effect(() => {
  const resetState = () => {
    lastEntityId = null;
    currentLocationId = null;
    locationName = "";
    locationFolder = "";
    locationProtected = false;
    locationNotes = "";
    locationStatusId = "";
    localLocationStatuses = [];
    initialStatus = null;
    pendingChanges.reset();
  };
  
  const cleanup = setupModalReset(resetState);
  return cleanup;
});

$effect(() => {
  if (entity) {
    const entityChanged = lastEntityId !== entity.id;
    
    // Only reset localLocationStatuses when entity changes (same pattern as EditThingForm/EditCharacterForm)
    // Don't reset when locationStatuses prop changes - preserve local edits
    // New locations all have a null id, so compare the object itself: resetting on every run would
    // discard what the user types, and loop, since this effect also reads the state it sets
    const newEntityChanged = !entity.id && lastNewEntity !== entity;
    lastNewEntity = entity.id ? null : entity;
    if (entityChanged || newEntityChanged) {
      pendingChanges.reset();
      // Update form fields when entity changes or when it's a new location
      locationName = entity.name || "";
      locationFolder = entity.folder || "";
      locationProtected = entity.protected ?? false;
      locationNotes = entity.builder_notes || "";
      locationStatusId = entity.StatusId ? String(entity.StatusId) : "";
      lastEntityId = entity.id;
      // Update currentLocationId when entity.id changes
      if (entity.id) {
        currentLocationId = entity.id;
      } else {
        // Reset currentLocationId when switching to a new location (entity.id is null)
        currentLocationId = null;
      }
      // Filter locationStatuses by the location's id and create local copy
      const statusesForThisLocation = (locationStatuses || []).filter(s => s.LocationId === entity.id);
      localLocationStatuses = statusesForThisLocation.slice();
      initialStatus = localLocationStatuses.find(s => s.label === "initial");
    }
    // When locationStatuses prop updates but entity hasn't changed, don't reset localLocationStatuses
    // This preserves user edits (same pattern as EditTextGroupForm)
  } else {
    // Clear all fields when entity is null
    lastEntityId = null;
    currentLocationId = null;
    locationName = "";
    locationFolder = "";
    locationProtected = false;
    locationNotes = "";
    locationStatusId = "";
  }
});

// While the builder shows a game, the status follows it. There are no unsaved changes to keep
let wasLive = false;
$effect(() => {
  const { isOn } = liveMode;
  const statusId = entity?.StatusId ? String(entity.StatusId) : "";
  if (isOn || wasLive) locationStatusId = statusId; // also when the written story is back
  wasLive = isOn;
});

// An inventory, or where the contents of a thing are
const isHidden = $derived(getHiddenLocationIds(characters, things).has(entity?.id));
const isInventory = $derived(characters.some(({ InventoryId }) => InventoryId && InventoryId === entity?.id));
$effect(() => setEditModalSize(isHidden ? 'sm' : 'xl'));

let isProtected = $derived(locationProtected);

let isDirty = $derived(
  entity 
    ? (
      pendingChanges.isDirty ||
      locationName !== (entity.name || "") ||
      locationFolder !== (entity.folder || "") ||
      locationNotes !== (entity.builder_notes || "") ||
      locationProtected !== (entity.protected ?? false) ||
      locationStatusId !== (entity.StatusId ? String(entity.StatusId) : "") ||
      !locationStatusesEqual(
        localLocationStatuses,
        (locationStatuses || []).filter(s => s.LocationId === entity.id)
      )
    )
    : (
      locationName.trim() !== ""
    )
);

// Track the location ID we're working with (may be different from entity.id if entity prop hasn't updated)
let currentLocationId = $state(null);

// Filter locationStatuses by the location's id
let locationStatusesForLocation = $derived.by(() => {
  // Use currentLocationId if entity.id is null (for new locations that were just saved)
  const locationId = entity?.id || currentLocationId;
  return locationId
    ? localLocationStatuses.filter(status => status.LocationId === locationId)
    : [];
});

// Marshal location statuses to only serializable fields (prevent non-serializable data from going over IPC)
let marshaledLocationStatuses = $derived(
  locationStatusesForLocation.map(s => ({
    id: s.id, // negative if it is not saved yet
    label: s.label || "",
    description: s.description || "",
    TransitionId: s.TransitionId ?? null,
    FinaleId: s.FinaleId ?? null,
    noImage: s.noImage ?? false,
    dark: s.dark ?? null,
    darkDescription: s.darkDescription || "",
    LocationId: s.LocationId
  }))
);

let modifiedEntity = $derived({
  ...(entity || {}),
  name: locationName,
  folder: locationFolder,
  protected: locationProtected,
  builder_notes: locationNotes,
  StatusId: locationStatusId ? Number(locationStatusId) : null
});

// An unsaved status without a proper label cannot be saved
let isValid = $derived(
  locationName.trim() !== "" &&
  !getNameError("location", locationName, entity) &&
  pendingChanges.isValid &&
  locationStatusesForLocation.every(s => !getStatusLabelError(s, locationStatusesForLocation))
);

const handleSave = async (close) => {
  if (!isDirty || !isValid || !modifiedEntity) return;
  const savedStatuses = (locationStatuses || []).filter(s => entity?.id && s.LocationId === entity.id);
  const saved = await saveChanges([
    { action: "save", type: "location", data: modifiedEntity },
    ...pendingChanges.getNewEntityOperations(),
    ...getStatusOperations("location-status", savedStatuses, marshaledLocationStatuses),
    ...pendingChanges.getOperations({
      withReverse: preferences.get('builder.auto-save-reverse-directions', true),
      folder: locationFolder
    })
  ]);
  if (!saved) return;
  if (close) {
    hideEditModal();
    return;
  }
  // Wait for the saved entity prop: if it was a draft, it now has an id
  await tick();
  reloadLocation();
  pendingChanges.commit();
};

// Replace the local values with the saved ones: names are normalized, new statuses have an id, and if the current
// status was deleted the location has another one
const reloadLocation = () => {
  locationName = entity?.name || "";
  locationStatusId = entity?.StatusId ? String(entity.StatusId) : "";
  const savedStatuses = (dataMap.get('location-status') || []).filter(s => s.LocationId === entity?.id);
  localLocationStatuses = savedStatuses.slice();
  initialStatus = savedStatuses.find(s => s.label === "initial");
};

const handleStatusUpdate = (index, updatedStatus) => {
  const statusToUpdate = locationStatusesForLocation[index];
  if (!statusToUpdate) return;
  
  localLocationStatuses = localLocationStatuses.map(s => {
    if (s.id === statusToUpdate.id && s.LocationId === entity?.id) {
      return { ...updatedStatus, LocationId: entity.id };
    }
    return s;
  });
  initialStatus = localLocationStatuses.find(s => s.label === "initial");
};

const handleStatusDelete = (index) => {
  const statusToDelete = locationStatusesForLocation[index];
  if (!statusToDelete) return;
  pendingChanges.discardStatus(statusToDelete.id);
  
  localLocationStatuses = localLocationStatuses.filter(s => !(s.id === statusToDelete.id && s.LocationId === entity?.id));
};

let isAddingStatus = $state(false);

// The image of a status as a data URL, including the unsaved changes, or null if it has none
const getStatusImage = async (statusId) => {
  const changed = pendingChanges.getImage(statusId);
  if (changed) return changed.dataUrl;
  // the name in the zip is the saved one, even if the user is changing it
  const savedStatus = (dataMap.get('location-status') || []).find(s => s.id === statusId);
  const imagePath = getStatusImageName(entity?.name, savedStatus?.label);
  if (!imagePath) return null;
  try {
    return (await mainAPI.fetchImageFile(imagePath)) || null;
  } catch (error) {
    console.error('Error fetching image:', error);
    alert('Failed to clone the image');
    return null;
  }
};

// Adds a status: a copy of another one, or an empty one if sourceId is null
const handleStatusAdd = async (sourceId) => {
  if (isNewLocation || isAddingStatus) return; // Don't allow adding statuses until location is saved
  isAddingStatus = true;
  const image = sourceId === null ? null : await getStatusImage(sourceId);
  isAddingStatus = false;

  const source = localLocationStatuses.find(s => s.id === sourceId);
  if (sourceId !== null && !source) return; // the form was closed in the meantime
  const id = pendingChanges.createStatusId();
  if (source) pendingChanges.cloneStatus(source.id, id);
  if (image) pendingChanges.setImage(id, image, null);
  localLocationStatuses = [...localLocationStatuses, {
    description: "",
    TransitionId: null,
    FinaleId: null,
    noImage: false,
    dark: null,
    ...source,
    id,
    label: "",
    LocationId: entity.id
  }];
};
</script>

<PictureFilter />
<div class="container-fluid bwc-edit-form">
  <div class="row pt-2">
    <EditFormHeader 
        {entity}
        type="location"
        isDirty={isDirty}
        isValid={isValid}
        isProtected={isProtected}
        onSave={handleSave}>
    </EditFormHeader>
    <div class="col-{isHidden ? '12' : '4'} px-0">
        <div class="container-fluid">
            <div class="row">
                <div class="col-12">
                    <div class="d-flex justify-content-between align-items-center">
                        <h6>Location{isInventory ? ' (inventory)' : isHidden ? ' (contents)' : ''}</h6>
                    </div>
                </div>
                <ReadOnlyWhileLive>
                <div class="col-{isHidden ? '12' : '6 pe-1'}">
                    <NameField type="location" {entity} bind:value={locationName} disabled={isProtected} />
                </div>
                {#if !isHidden}
                <div class="col-6 ps-1">
                    <div class="form-floating mb-2">
                        <select 
                            class="form-select" 
                            id="locationStatusId" 
                            bind:value={locationStatusId}
                            disabled={isProtected || isNewLocation}
                            aria-label="Location status">
                            {#each locationStatusesForLocation.filter(s => !isUnsavedStatusId(s.id)) as status}
                                <option value={String(status.id)}>{status.label || `Status ${status.id}`}</option>
                            {/each}
                        </select>
                        <label for="locationStatusId">Status</label>
                    </div>
                </div>
                {/if}
                <div class="col-3 pe-1">
                    <div class="form-check mb-3">
                        <input 
                        class="form-check-input" 
                        type="checkbox" 
                        id="locationProtected" 
                        bind:checked={locationProtected}>
                        <label class="form-check-label" for="locationProtected">
                        Protected
                        </label>
                    </div>
                </div>
                <div class="col-9 ps-1">
                    <div class="form-floating mb-2">
                        <input 
                        type="text" 
                        class="form-control" 
                        id="locationFolder" 
                        bind:value={locationFolder}
                        disabled={isProtected}
                        placeholder="Folder">
                        <label for="locationFolder">Folder</label>
                    </div>
                </div>
                <BuilderNotesField id="locationNotes" bind:value={locationNotes} />
                </ReadOnlyWhileLive>
                {#if !isNewLocation}
                <EntityLinks title="Things" label="Things in this location" type="thing" entities={things.filter(isHere)} amountsIn={entity.id} draft={createDraft("thing", place)} {openEntity} />
                <!-- a hidden location cannot contain characters, and the player cannot name it -->
                {#if !isHidden}
                <EntityLinks title="Characters" label="Characters in this location" type="character" entities={characters.filter(isHere)} draft={createDraft("character", place)} {openEntity} />
                <EntityLinks title="Words" label="Words of this location" type="word" entities={getWordsOfEntity("location", entity, words)} {openEntity} />
                {/if}
                {/if}
            </div>
        </div>
    </div>
    {#if !isHidden}
    <div class="col-8 px-0">
        <div class="container-fluid">
            <div class="row">
                <div class="col-12">
                    <div class="d-flex justify-content-between align-items-center">
                        <h6>Statuses</h6>
                    </div>
                    {#each locationStatusesForLocation as status, index}
                        <EditLocationStatus 
                            status={status}
                            {initialStatus}
                            textGroups={textGroups}
                            {locations}
                            {words}
                            {openEntity}
                            onUpdate={(updatedStatus) => handleStatusUpdate(index, updatedStatus)}
                            isCurrent={String(status.id) === locationStatusId}
                            labelError={getStatusLabelError(status, locationStatusesForLocation)}
                            onDelete={() => handleStatusDelete(index)}
                        />
                    {:else}
                        <div class="alert alert-info">
                            <small>{isNewLocation ? "The new location will be created with an 'initial' status" : "No statuses yet."}</small>
                        </div>
                    {/each}
                    {#if !isNewLocation && !liveMode.isOn}
                    {#key entity?.id}
                        <AddStatusButton statuses={locationStatusesForLocation} disabled={isAddingStatus} onAdd={handleStatusAdd} />
                    {/key}
                    {/if}
                </div>
            </div>
        </div>
    </div>
    {/if}
  </div>
</div>

