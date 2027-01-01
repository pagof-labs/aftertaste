<svelte:options customElement="{{
  tag: "bwc-edit-entity-modal",
  shadow: "none"
}}" />

<script>
import { saveChanges, saveEntity } from "../../../../core/entities/entity-utils.js";
import EntityIcon from "../EntityIcon.svelte";
import EditAutomaticVariableForm from "./EditAutomaticVariableForm.svelte";
import { mapFocus } from "../map/map-focus.svelte.js";
import { getHiddenLocationIds } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
import { getWordRows, hideEditModal, isMainCharacter, setEditModalSize } from "../utils.js";
import { REPLACE_FORM_EVENT } from "./form-utils.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";

// `entity` is the entity as it was when it was opened, or a draft without id, or null
let { type, entity = null } = $props();

const story = $derived(dataMap.get("story") ?? null);
const things = $derived(dataMap.get("thing") ?? []);
const characters = $derived(dataMap.get("character") ?? []);
const locations = $derived(dataMap.get("location") ?? []);
const texts = $derived(dataMap.get("text") ?? []);
const characterStatuses = $derived(dataMap.get("character-status") ?? []);
const locationStatuses = $derived(dataMap.get("location-status") ?? []);
const thingStatuses = $derived(dataMap.get("thing-status") ?? []);
const words = $derived(dataMap.get("word") ?? []);
const memories = $derived(dataMap.get("character-x-text-group") ?? []);
const textGroups = $derived(dataMap.get("text-group") ?? []);
const variables = $derived(dataMap.get("variable") ?? []);

// The entity as it is now, after the last save. The types of the modal have spaces instead of dashes
const saved = $derived(
  entity?.id ? (dataMap.get(type?.replace(/ /g, "-"))?.find((row) => row.id === entity.id) ?? entity) : entity
);
// A synonym of different names has a row for each of them, but its form is the same
const current = $derived(type === "word" && saved?.id ? getWordRows(saved, words)[0] : saved);

// Not in the class attribute: writing it again would remove the classes added by Bootstrap, and hide an open modal
$effect(() => setEditModalSize(modalSizeClass(type)));
let entityId = $derived(current?.id);

// The inventories, the contents of the things and the new locations are not on the map
const isOnMap = $derived(
  type === "location" &&
    !getHiddenLocationIds(characters, things).has(current?.id) &&
    Boolean(story?.locationPositions?.[current?.id])
);

function modalSizeClass(type) {
  if (type !== undefined) {
    switch (type) {
      case 'location':
      case 'thing':
      case 'character':
        return 'xl';
      case 'text group':
        return 'lg';
      case 'word':
      case 'variable':
      case 'automatic variable':
        return 'sm';
      default:
        return 'md';
    }
  }
}

/** Opens another entity in place of the current one, unless the user wants to keep the unsaved changes */
function openInstead(newType, newEntity) {
  const modal = document.getElementById("editModalCanvas");
  if (!modal.dispatchEvent(new CustomEvent(REPLACE_FORM_EVENT, { cancelable: true }))) return;
  // like app.js: assigning the properties here would hide the next values set from outside, if they are the same as before
  const host = document.getElementById("entityEditModal");
  host.type = newType.replace(/-/g, " "); // the types of the modal have spaces
  host.entity = newEntity;
  modal.querySelector(".offcanvas-body").scrollTop = 0;
  // the clicked button is removed, and Escape works only if the focus is in the modal
  modal.focus();
}

/** Closes the form, which covers the map, unless the user wants to keep the unsaved changes */
function showOnMap() {
  const modal = document.getElementById("editModalCanvas");
  const request = { id: String(current.id) };
  hideEditModal();
  if (!modal.classList.contains("hiding")) return; // cancelled
  // @ts-ignore - Bootstrap is available globally
  bootstrap.Tab.getOrCreateInstance("#bwc-editor-map-tab").show();
  modal.addEventListener("hidden.bs.offcanvas", () => (mapFocus.request = request), { once: true });
}
</script>

<style>
#editModalCanvas:global(.sm) {
  width: 40vw;
}
#editModalCanvas:global(.md) {
  width: 60vw;
}
#editModalCanvas:global(.lg) {
  width: 75vw;
}
#editModalCanvas:global(.xl) {
  width: 90vw;
}
.modal-title-bar {
  flex: 1 1 0;
  min-width: 8rem;
}
</style>

<div class="offcanvas offcanvas-end" tabindex="-1" id="editModalCanvas" aria-labelledby="editModalCanvasLabel">
  <div class="offcanvas-header">
    <div class="modal-title-bar d-flex flex-wrap column-gap-3 justify-content-start align-items-center">
        <h5 class="offcanvas-title" id="editModalCanvasLabel">
            <span class="text-light"><EntityIcon {type} isMain={isMainCharacter(type, current, story)} isContainer={Boolean(current?.container)} />{current?.id ? current.text ?? current.name : `New ${type}`}</span>
        </h5>
        <h6 class="offcanvas-title mt-1" id="editModalCanvasLabel">
            <span class="text-muted" title="id: {entityId}">{type}</span>
        </h6>
        {#if isOnMap}
        <button
          type="button"
          class="btn btn-sm btn-info"
          onclick={showOnMap}><i class="bi bi-crosshair me-1" aria-hidden="true"></i>Go to</button>
        {/if}
    </div>
    <!-- the form puts its buttons here: see EditFormHeader -->
    <div id="editFormActions"></div>
    <button type="button" class="ms-3 btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
  </div>
  <div class="offcanvas-body pt-0 px-1">
    {#if type === 'location'}
      <bwc-edit-location-form
        entity={current}
        locationStatuses={locationStatuses}
        textGroups={textGroups}
        {locations}
        {things}
        {characters}
        openEntity={openInstead}
        {words}></bwc-edit-location-form>
    {:else if type === 'thing'}
      <bwc-edit-thing-form 
        entity={current} 
        locations={locations}
        thingStatuses={thingStatuses}
        openEntity={openInstead}
        {words}></bwc-edit-thing-form>
    {:else if type === 'character'}
      <bwc-edit-character-form
        entity={current}
        locations={locations}
        characterStatuses={characterStatuses}
        textGroups={textGroups}
        {things}
        {memories}
        openEntity={openInstead}
        {words}
        {story}></bwc-edit-character-form>
    {:else if type === 'word'}
      <bwc-edit-word-form
        entity={current}
        words={words}
        openEntity={openInstead}
        save={(data, others) => saveChanges([{ action: "save", type: "word", data }, ...others])}></bwc-edit-word-form>
    {:else if type === 'text group'}
      <bwc-edit-text-group-form
        entity={current}
        texts={texts}
        save={(entity) => saveEntity("text-group", entity)}></bwc-edit-text-group-form>
    {:else if type === 'variable'}
      <bwc-edit-variable-form
        entity={current}
        {variables}
        save={(data) => saveEntity("variable", data)}
        openEntity={openInstead}></bwc-edit-variable-form>
    {:else if type === 'automatic variable'}
      <EditAutomaticVariableForm name={current?.name ?? ""} openEntity={openInstead} />
    {:else}
      {JSON.stringify(current)}
    {/if}
  </div>
</div>
