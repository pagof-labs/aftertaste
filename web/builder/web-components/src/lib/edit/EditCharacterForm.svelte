<svelte:options customElement="{{
  tag: "bwc-edit-character-form",
  shadow: "none"
}}" />

<script>
import { getHiddenLocationIds } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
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
import EditCharacterStatus from "./EditCharacterStatus.svelte";
import EntityLinks from "./EntityLinks.svelte";
import NameField, { getNameError } from "./NameField.svelte";
import { getWordsOfEntity } from './word-synonyms.js';

let {
  entity = null,
  locations = [],
  characterStatuses = [],
  textGroups = [],
  things = [],
  memories = [], // rows of character-x-text-group
  words = [],
  story = null,
  openEntity = (type, entity) => {} // opens another entity in place of this one
} = $props();

let characterName = $state("");
let characterVisible = $state(false);
let characterFolder = $state("");
let characterNotes = $state("");
let characterLocationId = $state("");
let characterInventoryId = $state("");
let characterStatusId = $state("");
let localCharacterStatuses = $state([]);
let initialStatus = $state(null);
let lastEntityId = $state(null);

// Unsaved possibilities and consequences, edited by the forms nested in the statuses
const pendingChanges = createPendingChanges('character', () => localCharacterStatuses);
setContext(PENDING_CHANGES, pendingChanges);

// Detect if this is a new character (not yet saved)
const isNewCharacter = $derived(!entity || !entity.id || entity.id === null);

// Check if this character is the main character
const isMainCharacter = $derived(entity?.name === story?.mainCharacterName);

// The texts which the character already remembers when the game starts, or in the game which is shown
const rememberedTexts = $derived.by(() => {
  const ids = new Set(memories.filter(({ CharacterId }) => CharacterId === entity?.id).map((m) => m.TextGroupId));
  return textGroups.filter(({ id }) => ids.has(id));
});

// Track the character ID we're working with (may be different from entity.id if entity prop hasn't updated)
let currentCharacterId = $state(null);

// Helper function to deep compare characterStatuses arrays
const characterStatusesEqual = createStatusEqualityChecker(['label', 'brief', 'presence', 'reference', 'description', 'TransitionId', 'FinaleId']);

const resetState = () => {
  lastEntityId = null;
  currentCharacterId = null;
  characterName = "";
  characterVisible = false;
  characterFolder = "";
  characterNotes = "";
  characterLocationId = "";
  characterInventoryId = "";
  characterStatusId = "";
  localCharacterStatuses = [];
  initialStatus = null;
  pendingChanges.reset();
};

// Reset all state when modal closes
$effect(() => setupModalReset(resetState));

$effect(() => {
  if (entity) {
    const entityChanged = lastEntityId !== entity.id;
    
    characterName = entity.name || "";
    characterVisible = entity.visible ?? false;
    characterFolder = entity.folder || "";
    characterNotes = entity.builder_notes || "";
    characterLocationId = entity.LocationId ? String(entity.LocationId) : "";
    characterInventoryId = entity.InventoryId ? String(entity.InventoryId) : "";
    characterStatusId = entity.StatusId ? String(entity.StatusId) : "";
    
    // Set defaults for new characters created from tree view (on initial load)
    // Check this before updating lastEntityId to catch the first render
    if (lastEntityId === null && !entity.id && entity.folder && entity.folder.trim() !== "") {
      characterVisible = true;
      
      // Find first location in the same folder, unless it was added from the form of its location
      const hiddenIds = getHiddenLocationIds(dataMap.get("character"), things);
      const locationsInFolder = (locations || []).filter(loc => loc.folder === entity.folder && !hiddenIds.has(loc.id));
      if (!entity.LocationId && locationsInFolder.length > 0) {
        characterLocationId = String(locationsInFolder[0].id);
      }
      // Update lastEntityId to prevent re-applying defaults on subsequent renders
      lastEntityId = entity.id;
    }
    
    // Only reset localCharacterStatuses when entity changes (same pattern as EditLocationForm)
    // Don't reset when characterStatuses prop changes - preserve local edits
    if (entityChanged) {
      pendingChanges.reset();
      lastEntityId = entity.id;
      
      // Update currentCharacterId when entity.id changes
      if (entity.id) {
        currentCharacterId = entity.id;
      }
      // Filter characterStatuses by the character's id and create local copy
      const statusesForThisCharacter = (characterStatuses || []).filter(s => s.CharacterId === entity.id);
      localCharacterStatuses = statusesForThisCharacter.slice();
      initialStatus = localCharacterStatuses.find(s => s.label === "initial");
    }
    // When characterStatuses prop updates but entity hasn't changed, don't reset localCharacterStatuses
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
      characterName !== (entity.name || "") ||
      characterVisible !== (entity.visible ?? false) ||
      characterNotes !== (entity.builder_notes || "") ||
      characterFolder !== (entity.folder || "") ||
      characterLocationId !== (entity.LocationId ? String(entity.LocationId) : "") ||
      characterInventoryId !== (entity.InventoryId ? String(entity.InventoryId) : "") ||
      characterStatusId !== (entity.StatusId ? String(entity.StatusId) : "") ||
      !characterStatusesEqual(
        localCharacterStatuses,
        (characterStatuses || []).filter(s => s.CharacterId === entity.id)
      )
    )
    : (
      characterName.trim() !== ""
    )
);

// A character cannot be inside a thing
const contentsIds = $derived(getHiddenLocationIds([], things));
const availableLocations = $derived(locations.filter(({ id }) => !contentsIds.has(id)));
let inventoryLocation = $derived(locations.find(({ id }) => String(id) === characterInventoryId));

// Filter characterStatuses by the character's id
let characterStatusesForCharacter = $derived.by(() => {
  // Use currentCharacterId if entity.id is null (for new characters that were just saved)
  const characterId = entity?.id || currentCharacterId;
  return characterId
    ? localCharacterStatuses.filter(status => status.CharacterId === characterId)
    : [];
});

// Marshal character statuses to only serializable fields (prevent non-serializable data from going over IPC)
let marshaledCharacterStatuses = $derived(
  characterStatusesForCharacter.map(s => ({
    id: s.id, // negative if it is not saved yet
    label: s.label || "",
    brief: s.brief || "",
    presence: s.presence || "",
    reference: s.reference || "",
    description: s.description || "",
    TransitionId: s.TransitionId ?? null,
    FinaleId: s.FinaleId ?? null,
    CharacterId: s.CharacterId
  }))
);


let modifiedEntity = $derived({
  ...(entity || {}),
  name: characterName,
  visible: characterVisible,
  folder: characterFolder,
  builder_notes: characterNotes,
  LocationId: characterLocationId ? Number(characterLocationId) : null,
  InventoryId: characterInventoryId ? Number(characterInventoryId) : null,
  StatusId: characterStatusId ? Number(characterStatusId) : null
});

// An unsaved status without a proper label cannot be saved
let isValid = $derived(
  characterName.trim() !== "" &&
  !getNameError("character", characterName, entity) &&
  pendingChanges.isValid &&
  characterStatusesForCharacter.every(s => !getStatusLabelError(s, characterStatusesForCharacter))
);

const handleSave = async (close) => {
  if (!dirty || !isValid || !modifiedEntity) return;
  const savedStatuses = (characterStatuses || []).filter(s => entity?.id && s.CharacterId === entity.id);
  const saved = await saveChanges([
    { action: "save", type: "character", data: modifiedEntity },
    ...pendingChanges.getNewEntityOperations(),
    ...getStatusOperations("character-status", savedStatuses, marshaledCharacterStatuses),
    ...pendingChanges.getOperations()
  ]);
  if (!saved) return;
  if (close) {
    hideEditModal();
    return;
  }
  // Wait for the saved entity prop: if it was a draft, it now has an id
  await tick();
  reloadCharacterStatuses();
  pendingChanges.commit();
};

// Replace the local statuses with the saved ones, which have ids and normalized fields
const reloadCharacterStatuses = () => {
  const savedStatuses = (dataMap.get('character-status') || []).filter(s => s.CharacterId === entity?.id);
  localCharacterStatuses = savedStatuses.slice();
  initialStatus = savedStatuses.find(s => s.label === "initial");
};

const handleStatusUpdate = (index, updatedStatus) => {
  const statusToUpdate = characterStatusesForCharacter[index];
  if (!statusToUpdate) return;
  
  const characterId = entity?.id || currentCharacterId;
  localCharacterStatuses = localCharacterStatuses.map(s => {
    if (s.id === statusToUpdate.id && s.CharacterId === characterId) {
      return { ...updatedStatus, CharacterId: characterId };
    }
    return s;
  });
  initialStatus = localCharacterStatuses.find(s => s.label === "initial");
};

const handleStatusDelete = (index) => {
  const statusToDelete = characterStatusesForCharacter[index];
  if (!statusToDelete) return;
  pendingChanges.discardStatus(statusToDelete.id);
  
  const characterId = entity?.id || currentCharacterId;
  localCharacterStatuses = localCharacterStatuses.filter(s => !(s.id === statusToDelete.id && s.CharacterId === characterId));
};

// Adds a status: a copy of another one, or an empty one if sourceId is null
const handleStatusAdd = (sourceId) => {
  if (isNewCharacter) return; // Don't allow adding statuses until character is saved
  const source = localCharacterStatuses.find(s => s.id === sourceId);
  const id = pendingChanges.createStatusId();
  if (source) pendingChanges.cloneStatus(source.id, id);
  localCharacterStatuses = [...localCharacterStatuses, {
    brief: "",
    presence: "",
    reference: "",
    description: "",
    TransitionId: null,
    FinaleId: null,
    ...source,
    id,
    label: "",
    CharacterId: entity?.id || currentCharacterId
  }];
};
</script>

<div class="container-fluid bwc-edit-form">
  <div class="row pt-2">
    <EditFormHeader 
        {entity}
        type="character"
        isDirty={dirty}
        isValid={isValid}
        onSave={handleSave}>
    </EditFormHeader>
        <div class="col-4 px-0">
            <div class="container-fluid">
                <div class="row">
                    <div class="col-12">
                        <div class="d-flex justify-content-between align-items-center">
                            <h6>Character</h6>
                            {#if isMainCharacter}
                                <span class="badge bg-info">Main Character</span>
                            {/if}
                        </div>
                    </div>
                    <ReadOnlyWhileLive>
                    <div class="col-6 pe-1">
                        <NameField type="character" {entity} bind:value={characterName} />
                    </div>
                    <div class="col-6 ps-1">
                        <div class="form-floating mb-2">
                            <select 
                            class="form-select" 
                            id="characterInventory" 
                            bind:value={characterInventoryId}
                            disabled
                            aria-label="Character inventory">
                            {#if inventoryLocation}
                                <option value={String(inventoryLocation.id)}>{inventoryLocation.name}</option>
                            {/if}
                            </select>
                            <label for="characterInventory">Inventory</label>
                        </div>
                    </div>
                    <div class="col-6 pe-1">
                        <div class="form-floating mb-2">
                            <select 
                            class="form-select" 
                            id="characterLocation" 
                            bind:value={characterLocationId}
                            aria-label="Character location">
                            {#each availableLocations as location}
                                <option value={String(location.id)}>{location.name}</option>
                            {/each}
                            </select>
                            <label for="characterLocation">Location</label>
                        </div>
                    </div>
                    <div class="col-6 ps-1">
                        <div class="form-floating mb-2">
                        <select 
                            class="form-select" 
                            id="characterStatusId" 
                            bind:value={characterStatusId}
                            disabled={isNewCharacter}
                            aria-label="Character status">
                            {#each characterStatusesForCharacter.filter(s => !isUnsavedStatusId(s.id)) as status}
                                <option value={String(status.id)}>{status.label || `Status ${status.id}`}</option>
                            {/each}
                        </select>
                        <label for="characterStatusId">Status</label>
                        </div>
                    </div>
                    <div class="col-6 pe-1">
                        <div class="form-check mb-3">
                            <input 
                            class="form-check-input" 
                            type="checkbox" 
                            id="characterVisible" 
                            bind:checked={characterVisible}>
                            <label class="form-check-label" for="characterVisible">
                            Visible
                            </label>
                        </div>
                    </div>
                    <div class="col-6 ps-1">
                        <div class="form-floating mb-2">
                            <input 
                            type="text" 
                            class="form-control" 
                            id="characterFolder" 
                            bind:value={characterFolder}
                            placeholder="Folder">
                            <label for="characterFolder">Folder</label>
                        </div>
                    </div>
                    <BuilderNotesField id="characterNotes" bind:value={characterNotes} />
                    </ReadOnlyWhileLive>
                    {#if !isNewCharacter}
                    <!-- the one which is selected, also if it is not saved yet -->
                    <EntityLinks title="Location" label="Location of this character" type="location" entities={locations.filter(({ id }) => String(id) === characterLocationId)} {openEntity} />
                    <EntityLinks title="Inventory" emptyText="Empty" label="Things in the inventory" type="thing" entities={things.filter(({ LocationId }) => LocationId && LocationId === entity.InventoryId)} draft={entity.InventoryId ? createDraft("thing", { LocationId: entity.InventoryId, folder: entity.folder }) : null} {openEntity} />
                    <EntityLinks title="Memory" emptyText="Empty" label="Texts in the memory" type="text-group" entities={rememberedTexts} {openEntity} />
                    <EntityLinks title="Words" label="Words of this character" type="word" entities={getWordsOfEntity("character", entity, words)} {openEntity} />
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
                        {#each characterStatusesForCharacter as status, index}
                            <EditCharacterStatus 
                                status={status}
                                textGroups={textGroups}
                                {words}
                                onUpdate={(updatedStatus) => handleStatusUpdate(index, updatedStatus)}
                                isCurrent={String(status.id) === characterStatusId}
                                labelError={getStatusLabelError(status, characterStatusesForCharacter)}
                                onDelete={() => handleStatusDelete(index)}
                            />
                        {:else}
                            <div class="alert alert-info">
                                <small>{isNewCharacter ? "The new character will be created with an 'initial' status" : "No statuses yet."}</small>
                            </div>
                        {/each}
                        {#if !isNewCharacter && !liveMode.isOn}
                        {#key entity?.id}
                            <AddStatusButton statuses={characterStatusesForCharacter} onAdd={handleStatusAdd} />
                        {/key}
                        {/if}
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>

