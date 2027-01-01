<svelte:options customElement="{{
  tag: "bwc-edit-location-status",
  shadow: "none"
}}" />

<script>
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { mainAPI } from "../../../../../main/main-worker.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { getContext, untrack } from "svelte";
import EditLocationStatusBasicForm from './EditLocationStatusBasicForm.svelte';
import DirectionCompass from './DirectionCompass.svelte';
import EditLocationStatusDirectionsForm from './EditLocationStatusDirectionsForm.svelte';
import EditStatusConsequencesForm from './EditStatusConsequencesForm.svelte';
import InheritanceBadge from './InheritanceBadge.svelte';
import EditStatusPossibilitiesForm from './EditStatusPossibilitiesForm.svelte';
import { getStatusImageName } from "../../../../../../aftertaste/brew/engine/utils/image-names.js";
import StatusCard from './StatusCard.svelte';
import { isUnsavedStatusId } from './form-utils.js';
import { PENDING_CHANGES } from './pending-changes.svelte.js';

let {
  status = null,
  textGroups = [],
  locations = [],
  words = [],
  labelError = "", // what is wrong with the label, if anything
  openEntity = (type, entity) => {}, // opens another entity in place of the location
  isCurrent = false, // whether it is the one selected in the form
  onUpdate = () => {},
  onDelete = () => {}
} = $props();

// Provided by the location form, which saves the changes
const pendingChanges = getContext(PENDING_CHANGES);

let statusLabel = $state("");
let statusDescription = $state("");
let statusId = $state(null);
let transitionId = $state("");
let finaleId = $state("");
// An unsaved status was just added by the user: start with its basic information open and the label focused.
// The sections of the others start closed
let openBasicInfo = $state(untrack(() => isUnsavedStatusId(status?.id)));

// Track the last statusId we processed to prevent unnecessary reloads
let lastProcessedStatusId = $state(null);

// Image modal state
let imageModalOpen = $state(false);
let imageUrl = $state("");
let imageError = $state(false);
let imageFileInput = $state(null);
let thumbnailButton = $state(null);

// Always reset from prop (same pattern as EditTextForm)
// The parent (EditLocationForm) maintains localLocationStatuses and updates it when user edits
// So when the prop updates, it already has the user's edits
$effect(() => {
  if (status) {
    const newStatusId = status.id ?? null;
    
    // Only process if statusId actually changed
    if (newStatusId !== lastProcessedStatusId) {
      lastProcessedStatusId = newStatusId;
      statusLabel = status.label || "";
      statusDescription = status.description || "";
      statusId = newStatusId;
    }
    // also after saving: the new text groups had temporary ids
    transitionId = status.TransitionId ? String(status.TransitionId) : "";
    finaleId = status.FinaleId ? String(status.FinaleId) : "";
  } else {
    // Status is null, reset everything
    if (lastProcessedStatusId !== null) {
      lastProcessedStatusId = null;
      statusId = null;
    }
  }
});

const handleStatusChange = (changes = {}) => {
  onUpdate({
    id: statusId ?? null,
    label: statusLabel,
    description: statusDescription,
    TransitionId: transitionId ? Number(transitionId) : null,
    FinaleId: finaleId ? Number(finaleId) : null,
    noImage: status?.noImage ?? false,
    LocationId: status?.LocationId ?? null,
    ...changes
  });
};

// Use the saved names: the image is renamed only when the location is saved. Unsaved statuses have no path yet
const getImagePath = (id) => {
  const savedStatus = (dataMap.get('location-status') || []).find(s => s.id === id);
  return getStatusImageName(locations.find(loc => loc.id === savedStatus?.LocationId)?.name, savedStatus?.label);
};
let imagePath = $derived(getImagePath(statusId));
let initialStatusId = $derived(pendingChanges.getInitialStatusId(statusId));
let initialImagePath = $derived(initialStatusId === null ? null : getImagePath(initialStatusId));

// The saved images of this status and of the initial one, as data URLs
let savedImageUrl = $state(null);
let savedInitialImageUrl = $state(null);
let imageLoading = $state(false);

// Including the unsaved changes
const getImageUrl = (id, savedUrl) => {
  const changed = pendingChanges.getImage(id);
  return changed ? changed.dataUrl : savedUrl;
};
let ownImageUrl = $derived(getImageUrl(statusId, savedImageUrl));
let inheritedImageUrl = $derived(initialStatusId === null ? null : getImageUrl(initialStatusId, savedInitialImageUrl));
let isNegated = $derived(!ownImageUrl && Boolean(status?.noImage));
let imageState = $derived.by(() => {
  if (ownImageUrl) return inheritedImageUrl ? 'overrides' : 'own';
  if (isNegated) return 'negated';
  return inheritedImageUrl ? 'inherited' : 'own';
});

// The image to show
let imageUrlValue = $derived(ownImageUrl || (isNegated ? null : inheritedImageUrl));

// The name of the downloaded file: the one it has in the zip, if the status which owns the image is saved
let imageFileName = $derived((ownImageUrl ? imagePath : initialImagePath) || `${statusLabel || 'image'}.svg`);

const fetchImage = (path) =>
  path
    ? mainAPI.fetchImageFile(path).catch((error) => {
        console.error('Error fetching image:', error);
        return null;
      })
    : null;

// Fetch the saved images from the zip when their paths change, and after saving
$effect(() => {
  pendingChanges.version;
  let isCurrent = true; // false if other images were requested in the meantime
  imageLoading = Boolean(imagePath || initialImagePath);
  Promise.all([fetchImage(imagePath), fetchImage(initialImagePath)]).then(([own, initial]) => {
    if (!isCurrent) return;
    savedImageUrl = own || null;
    savedInitialImageUrl = initial || null;
    imageLoading = false;
  });
  return () => {
    isCurrent = false;
  };
});

// Handle image load error
const handleImageError = () => {
  imageError = true;
};

// Handle image load success
const handleImageLoad = () => {
  imageError = false;
};

// Open image modal
const openImageModal = () => {
  if (imageUrlValue) {
    imageUrl = imageUrlValue;
    imageModalOpen = true;
  }
};

// Close image modal
const closeImageModal = () => {
  imageModalOpen = false;
  imageUrl = "";
  // the focus can be in the closed image, and the form needs it for the next Escape
  thumbnailButton?.focus();
};

// Before the form, which would close itself
const handleWindowKeydown = (event) => {
  if (!imageModalOpen || event.key !== "Escape") return;
  event.preventDefault();
  event.stopPropagation();
  closeImageModal();
};

// Handle file input change
const handleFileInputChange = async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  // Validate file type (SVG only)
  if (!file.name.toLowerCase().endsWith('.svg')) {
    alert('Please select an SVG file.');
    return;
  }

  const changedStatusId = statusId;
  try {
    // Read file as text (SVG is text-based) and convert to base64
    const fileText = await file.text();
    const base64 = btoa(unescape(encodeURIComponent(fileText)));
    pendingChanges.setImage(changedStatusId, `data:image/svg+xml;base64,${base64}`, savedImageUrl);
    if (status?.noImage) handleStatusChange({ noImage: false });
  } catch (error) {
    console.error('Error reading image:', error);
    alert(`Error reading image: ${error.message}`);
  } finally {
    // Reset file input, so that the same file can be chosen again
    if (imageFileInput) {
      imageFileInput.value = '';
    }
  }
};

// Handle set image button click
const handleSetImageClick = () => {
  if (imageFileInput) {
    imageFileInput.click();
  }
};

// Handle remove image
const handleRemoveImage = () => {
  const note = inheritedImageUrl ? ' The one of the initial status will be shown.' : '';
  if (confirm(`Are you sure you want to remove this image?${note}`)) {
    pendingChanges.setImage(statusId, null, savedImageUrl);
  }
};

// The compass covers the button of its section: where it has no exit to open, a click is for that button
let directionsButton = $state(null);
const handleCompassClick = (event) => {
  if (!event.target.closest("button")) directionsButton.click();
};
</script>

<style>
/* The compass is over the button of the section, in its center: a button cannot contain others */
.directions-header {
  display: grid;
}
.directions-header > * {
  grid-area: 1 / 1;
}
.directions-compass {
  place-self: center;
  z-index: 4; /* Bootstrap gives 3 to the button with the focus */
  cursor: pointer;
  height: 4.1rem;
  overflow: hidden;
  transition: 0.35s ease; /* as the section, which Bootstrap opens */
  transition-property: height, opacity, visibility;
}
/* The open section has its own buttons, and its title is as high as the others. Bootstrap changes the class */
.accordion-header:has(> :global(.accordion-button:not(.collapsed))) + .directions-compass {
  height: 2rem; /* less than the button, which decides the height */
  opacity: 0;
  visibility: hidden;
}
@media (prefers-reduced-motion: reduce) {
  .directions-compass {
    transition: none;
  }
}
</style>

<svelte:window onkeydowncapture={handleWindowKeydown} />

<StatusCard
    statusId={status?.id ?? null}
    label={statusLabel}
    {labelError}
    {isCurrent}
    onClose={() => (openBasicInfo = false)}
    {onDelete}>
            <div class="flex-grow-1">
                <div class="accordion accordion-flush" id="location-status-{statusId}-accordion">
                    <div class="accordion-item">
                        <h2 class="accordion-header">
                            <button class="accordion-button {openBasicInfo ? '' : 'collapsed'} p-2" type="button" data-bs-toggle="collapse"
                                    data-bs-target="#flush-collapse-location-status-{statusId}-basic" aria-expanded={openBasicInfo}
                                    aria-controls="flush-collapse-location-status-{statusId}-basic">
                                Basic status information
                            </button>
                        </h2>
                        <div id="flush-collapse-location-status-{statusId}-basic" class="accordion-collapse collapse {openBasicInfo ? 'show' : ''}"
                             data-bs-parent="#location-status-{statusId}-accordion">
                            <div class="accordion-body p-2">
                                <ReadOnlyWhileLive>
                                <EditLocationStatusBasicForm
                                    focusLabel={openBasicInfo}
                                    {labelError}
                                    bind:statusLabel
                                    bind:statusDescription
                                    bind:transitionId
                                    bind:finaleId
                                    {statusId}
                                    {textGroups}
                                    onStatusChange={() => handleStatusChange()}
                                />
                                </ReadOnlyWhileLive>
                            </div>
                        </div>
                    </div>
                    <div class="accordion-item">
                        <h2 class="accordion-header">
                            <button class="accordion-button collapsed p-2" type="button" data-bs-toggle="collapse"
                                    data-bs-target="#flush-collapse-location-status-{statusId}-image" aria-expanded="false"
                                    aria-controls="flush-collapse-location-status-{statusId}-image">
                                Image
                            </button>
                        </h2>
                        <div id="flush-collapse-location-status-{statusId}-image" class="accordion-collapse collapse"
                             data-bs-parent="#location-status-{statusId}-accordion">
                            <div class="accordion-body p-2">
                                {#if imagePath || isUnsavedStatusId(statusId)}
                                    <input
                                        type="file"
                                        accept=".svg"
                                        bind:this={imageFileInput}
                                        onchange={handleFileInputChange}
                                        style="display: none;"
                                    />
                                    <ReadOnlyWhileLive>
                                    <div class="d-flex gap-2 mb-2">
                                        <button
                                            type="button"
                                            class="btn btn-sm btn-primary"
                                            onclick={handleSetImageClick}
                                            disabled={imageLoading}
                                        >
                                            Set Image
                                        </button>
                                        {#if imageUrlValue && !imageLoading}
                                            <a
                                                class="btn btn-sm btn-outline-secondary"
                                                href={imageUrlValue}
                                                download={imageFileName}
                                            >
                                                Download Image
                                            </a>
                                        {/if}
                                        {#if ownImageUrl}
                                            <button
                                                type="button"
                                                class="btn btn-sm btn-outline-danger"
                                                onclick={handleRemoveImage}
                                                disabled={imageLoading}
                                            >
                                                Remove Image
                                            </button>
                                        {:else if isNegated}
                                            <button
                                                type="button"
                                                class="btn btn-sm btn-outline-secondary"
                                                onclick={() => handleStatusChange({ noImage: false })}
                                                disabled={imageLoading}
                                            >
                                                Restore inherited
                                            </button>
                                        {:else if inheritedImageUrl}
                                            <button
                                                type="button"
                                                class="btn btn-sm btn-outline-danger"
                                                onclick={() => handleStatusChange({ noImage: true })}
                                                disabled={imageLoading}
                                            >
                                                Negate
                                            </button>
                                        {/if}
                                        {#if !imageLoading}
                                            <span class="align-self-center"><InheritanceBadge state={imageState} /></span>
                                        {/if}
                                    </div>
                                    </ReadOnlyWhileLive>
                                    {#if imageLoading}
                                        <div class="text-center">
                                            <div class="spinner-border spinner-border-sm" role="status">
                                                <span class="visually-hidden">Loading...</span>
                                            </div>
                                        </div>
                                    {:else if imageUrlValue}
                                        <div class="text-center">
                                            <button
                                                bind:this={thumbnailButton}
                                                type="button"
                                                class="btn p-0 border-0 rounded-0 status-image"
                                                onclick={openImageModal}
                                                onkeydown={(e) => e.key === 'Enter' && openImageModal()}
                                                aria-label="Open image in full size"
                                            >
                                                <img 
                                                    src={imageUrlValue}
                                                    alt=""
                                                    style="max-height: 100px; width: auto;"
                                                    onerror={handleImageError}
                                                    onload={handleImageLoad}
                                                    class={['img-thumbnail rounded-0', imageState === 'inherited' && 'opacity-50']}
                                                />
                                            </button>
                                            {#if imageError}
                                                <p class="text-muted small mt-2">No image</p>
                                            {/if}
                                        </div>
                                    {:else}
                                        <p class="text-muted small">No image</p>
                                    {/if}
                                {:else}
                                    <p class="text-muted small">No image available (location or status label missing)</p>
                                {/if}
                            </div>
                        </div>
                    </div>
                    <div class="accordion-item">
                        <div class="directions-header">
                        <h2 class="accordion-header d-flex">
                            <button bind:this={directionsButton} class="accordion-button collapsed p-2" type="button" data-bs-toggle="collapse"
                                    data-bs-target="#flush-collapse-location-status-{statusId}-directions" aria-expanded="false"
                                    aria-controls="flush-collapse-location-status-{statusId}-directions">
                                Directions
                            </button>
                        </h2>
                        <div class="directions-compass py-1" role="presentation" onclick={handleCompassClick}>
                            <DirectionCompass {statusId} locationId={status?.LocationId} {locations} {words} {openEntity} />
                        </div>
                        </div>
                        <div id="flush-collapse-location-status-{statusId}-directions" class="accordion-collapse collapse"
                             data-bs-parent="#location-status-{statusId}-accordion">
                            <div class="accordion-body p-2">
                                <!-- its fields are read-only while live, but not its buttons, which navigate -->
                                <EditLocationStatusDirectionsForm
                                    {statusId}
                                    locationId={status?.LocationId}
                                    {locations}
                                    {words}
                                    {openEntity}
                                />
                            </div>
                        </div>
                    </div>
                    <div class="accordion-item">
                        <h2 class="accordion-header">
                            <button class="accordion-button collapsed p-2" type="button" data-bs-toggle="collapse"
                                    data-bs-target="#flush-collapse-location-status-{statusId}-actions" aria-expanded="false"
                                    aria-controls="flush-collapse-location-status-{statusId}-actions">
                                Actions
                            </button>
                        </h2>
                        <div id="flush-collapse-location-status-{statusId}-actions" class="accordion-collapse collapse"
                             data-bs-parent="#location-status-{statusId}-accordion">
                            <div class="accordion-body p-2">
                                <ReadOnlyWhileLive>
                                <EditStatusConsequencesForm
                                    entityType="location"
                                    {status}
                                    {statusId}
                                    {words}
                                />
                                </ReadOnlyWhileLive>
                            </div>
                        </div>
                    </div>
                    <div class="accordion-item">
                        <h2 class="accordion-header">
                            <button class="accordion-button collapsed p-2" type="button" data-bs-toggle="collapse"
                                    data-bs-target="#flush-collapse-location-status-{statusId}-possibilities" aria-expanded="false"
                                    aria-controls="flush-collapse-location-status-{statusId}-possibilities">
                                Possibilities
                            </button>
                        </h2>
                        <div id="flush-collapse-location-status-{statusId}-possibilities" class="accordion-collapse collapse"
                             data-bs-parent="#location-status-{statusId}-accordion">
                            <div class="accordion-body p-2">
                                <ReadOnlyWhileLive>
                                <EditStatusPossibilitiesForm
                                    {statusId}
                                    {words}
                                />
                                </ReadOnlyWhileLive>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
</StatusCard>

<!-- Image Modal -->
{#if imageModalOpen}
    <div 
        class="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
        style="background-color: rgba(0, 0, 0, 0.8); z-index: 1050;"
        onclick={closeImageModal}
        role="presentation"
        tabindex="-1"
    >
        <div 
            class="position-relative status-image"
            style="max-width: 90vw; max-height: 90vh; padding: 8px;"
            onclick={(e) => e.stopPropagation()}
            role="presentation"
        >
            <button
                type="button"
                class="btn-close btn-close-white position-absolute top-0 end-0 m-2"
                style="z-index: 1051;"
                onclick={closeImageModal}
                aria-label="Close"
            ></button>
            <img 
                src={imageUrl}
                alt=""
                style="max-width: 80vw; max-height: 80vh; width: auto; height: auto;"
                class="img-fluid"
            />
        </div>
    </div>
{/if}

