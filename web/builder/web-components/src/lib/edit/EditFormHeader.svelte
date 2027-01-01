<script>
import { liveMode } from "../../../../core/live-mode.svelte.js";
import { saveChanges } from "../../../../core/entities/entity-utils.js";
import { hideEditModal } from "../utils.js";
import { REPLACE_FORM_EVENT } from "./form-utils.js";

let {
  entity = null, // the saved entity, or a draft without id, which cannot be deleted
  type, // e.g. "text-group"
  isDirty = false,
  isValid = true,
  isProtected = false,
  isDeletable = true, // false for what every story has: there is no button to delete it
  deletedIds = [entity?.id], // what is deleted with the button: a word can have more rows
  modalId = "editModalCanvas",
  actionsId = "editFormActions", // the element of the header of the modal where the buttons go
  onSave = async (close) => {} // close: whether to close the modal after saving
} = $props();

let isSaving = $state(false);

const handleSave = async (close) => {
  // Saving a draft twice would create two entities
  if (isSaving) return;
  isSaving = true;
  try {
    await onSave(close);
  } finally {
    isSaving = false;
  }
};

// What the engine deletes together with an entity: see afterDelete in entity-types.js
const DELETED_WITH = {
  thing: ["statuses", "possibilities", "consequences", "name word and its synonyms"],
  location: [
    "statuses",
    "images",
    "possibilities",
    "consequences",
    "directions from and to this location",
    "name word and its synonyms",
  ],
  character: ["statuses", "possibilities", "consequences", "inventory", "name word and its synonyms"],
  word: ["possibilities", "consequences", "directions which use this word"],
  "text-group": ["texts"],
};

const canDelete = $derived(!entity?.protected && !entity?.reserved);

const handleDelete = async () => {
  if (isSaving) return;
  const name = `${type.replace(/-/g, " ")} "${entity.name ?? entity.text}"`;
  const list = DELETED_WITH[type]?.map((item) => `- ${item}`).join("\n");
  const others = list ? `\n\nThese will be deleted as well, if present:\n${list}` : "";
  if (!confirm(`Are you sure you want to delete the ${name}?${others}`)) return;
  isSaving = true;
  try {
    const deleted = await saveChanges(
      deletedIds.map((id) => ({ action: "delete", type, id })),
      `Failed to delete the ${name}`
    );
    if (deleted) hideEditModal(modalId);
  } finally {
    isSaving = false;
  }
};

const canDiscardChanges = () =>
  !isDirty || confirm("You have unsaved changes, and they will be lost. Do you want to close the form?");

// Every way to close the modal (its button, Escape, a click outside) triggers the first event, and opening another entity
// in its place the second one (see openInstead in EditEntityModal). Both can be cancelled
$effect(() => {
  const modal = document.getElementById(modalId);
  const handleHide = (event) => {
    // after saving or deleting there is nothing to lose
    if (!isSaving && !canDiscardChanges()) event.preventDefault();
  };
  const handleReplace = (event) => {
    // the end of the saving would act on the form of the other entity
    if (isSaving || !canDiscardChanges()) event.preventDefault();
  };
  modal.addEventListener("hide.bs.offcanvas", handleHide);
  modal.addEventListener(REPLACE_FORM_EVENT, handleReplace);
  return () => {
    modal.removeEventListener("hide.bs.offcanvas", handleHide);
    modal.removeEventListener(REPLACE_FORM_EVENT, handleReplace);
  };
});

// Moves the buttons to the header of the modal, which is outside the custom element of the form
const inModalHeader = (node) => {
  document.getElementById(actionsId).append(node);
  return () => node.remove();
};
</script>

<style>
/* In a narrow modal the message goes below the buttons */
.edit-form-actions {
    display: flex;
    flex-flow: row-reverse wrap;
    align-items: center;
    gap: 0.25rem 1rem;
}
.alert-custom {
    padding: 6px 10px !important;
}
</style>

<div class="col-12">
    <div class="edit-form-actions" {@attach inModalHeader}>
        {#if !liveMode.isOn}
        <div class="d-flex justify-content-end gap-2">
            {#if entity?.id && isDeletable}
            <button 
                type="button" 
                class="btn btn-sm btn-danger" 
                disabled={!canDelete || isSaving}
                onclick={handleDelete}>
                Delete
            </button>
            {/if}
            <button 
                type="button" 
                class="btn btn-sm btn-outline-primary" 
                disabled={!isDirty || !isValid || isSaving}
                onclick={() => handleSave(false)}>
                Save and continue
            </button>
            <button 
                type="button" 
                class="btn btn-sm btn-primary" 
                disabled={!isDirty || !isValid || isSaving}
                onclick={() => handleSave(true)}>
                Save
            </button>
        </div>
        {/if}
        <small class="text-warning {isDirty ? '' : 'invisible'}">You have unsaved changes</small>
    </div>
    {#if isProtected && !isDirty}
    <div class="alert alert-warning alert-custom mb-3">
        <small>This entity is protected: only its notes{type === "word" ? " and synonyms" : ""} can be edited (unless the "protected" property is unset).</small>
    </div>
    {/if}
</div>
