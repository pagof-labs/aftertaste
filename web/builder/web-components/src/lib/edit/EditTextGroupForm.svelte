<svelte:options customElement="{{
  tag: "bwc-edit-text-group-form",
  shadow: "none"
}}" />

<script>
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { tick } from "svelte";
import { hideEditModal } from "../utils.js";
import { setupModalReset } from "./form-utils.js";
import EditTextForm from "./EditTextForm.svelte";
import EditFormHeader from "./EditFormHeader.svelte";

let {
  entity = null,
  texts = [],
  save = () => {}
} = $props();

let textGroupName = $state("");
let localTexts = $state([]);

// Track previous entity.id and texts to only update when props actually change
let previousEntityId = $state(null);
let previousTextsIds = $state('');

// Discard the unsaved changes when the modal closes: the same entity can be opened again
let resetCount = $state(0);
$effect(() => setupModalReset(() => {
  previousEntityId = null;
  resetCount++;
}));

$effect(() => {
  resetCount;
  if (entity) {
    const currentEntityId = entity.id;
    const currentTextsIds = (texts || []).filter(t => t.TextGroupId === entity.id).map(t => t.id).sort().join(',');
    
    // Only update if entity.id changed or texts prop changed (not from internal localTexts changes)
    const entityChanged = previousEntityId !== currentEntityId;
    const textsChanged = previousTextsIds !== currentTextsIds;
    
    if (entityChanged || textsChanged) {
      textGroupName = entity.name || "";
      // Filter texts to only include those belonging to this text group, then sort by position
      const textsForThisGroup = (texts || []).filter(t => t.TextGroupId === entity.id);
      const sortedTexts = textsForThisGroup.slice().sort((a, b) => (a.position || 0) - (b.position || 0));
      
      localTexts = sortedTexts;
      previousEntityId = currentEntityId;
      previousTextsIds = currentTextsIds;
    }
  } else {
    // Clear all fields when in add mode (entity is null)
    // Write without reading, or the effect would run again and clear what the user types
    textGroupName = "";
    localTexts = [];
    previousEntityId = null;
    previousTextsIds = '';
  }
});

// Helper function to deep compare texts arrays
function textsEqual(a, b) {
  if (!a && !b) return true;
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  
  const sortedA = a.slice().sort((x, y) => (x.position || 0) - (y.position || 0));
  const sortedB = b.slice().sort((x, y) => (x.position || 0) - (y.position || 0));
  
  for (let i = 0; i < sortedA.length; i++) {
    if (sortedA[i].id !== sortedB[i].id ||
        sortedA[i].text !== sortedB[i].text ||
        sortedA[i].position !== sortedB[i].position) {
      return false;
    }
  }
  return true;
}

// Validation: Name is mandatory
let isValid = $derived(textGroupName.trim() !== "");

let dirty = $derived(
  entity 
    ? (
      textGroupName !== (entity.name || "") ||
      !textsEqual(localTexts, (texts || []).filter(t => t.TextGroupId === entity.id))
    )
    : (
      textGroupName !== "" ||
      localTexts.length > 0
    )
);

// Filter texts by the text group's id (or all localTexts in add mode)
let textsForTextGroup = $derived(
  entity && entity.id
    ? localTexts.filter(text => text.TextGroupId === entity.id)
    : localTexts
);


let modifiedEntity = $derived({
  ...(entity || {}),
  id: entity?.id || null,
  name: textGroupName,
  texts: textsForTextGroup.map(t => ({
    id: t.id,
    text: t.text || "",
    position: t.position ?? 0
  }))
});

const handleSave = async (close) => {
  if (dirty && isValid && modifiedEntity) {
    const success = await save(modifiedEntity);
    if (!success) return;
    if (close) {
      hideEditModal();
    } else {
      // Wait for the saved props, then make the effect load them into the form
      await tick();
      previousEntityId = null;
    }
  }
};

// The texts are matched by reference, because the new ones have no id yet
const handleTextUpdate = (index, updatedText) => {
  const textToUpdate = textsForTextGroup[index];
  if (!textToUpdate) return;

  localTexts = localTexts.map(t =>
    t === textToUpdate ? { ...updatedText, TextGroupId: textToUpdate.TextGroupId } : t
  );
};

const handleTextDelete = (index) => {
  const textToDelete = textsForTextGroup[index];
  if (!textToDelete) return;

  // localTexts is in order of position: make the positions sequential again (0, 1, 2, ...)
  localTexts = localTexts.filter(t => t !== textToDelete).map((t, position) => ({ ...t, position }));
};

const handleAddText = () => {
  const newPosition = textsForTextGroup.length > 0 
    ? Math.max(...textsForTextGroup.map(t => t.position || 0)) + 1 
    : 0;
  localTexts = [...localTexts, {
    id: null,
    text: "",
    position: newPosition,
    TextGroupId: entity?.id || null
  }];
};
</script>

<div class="container-fluid bwc-edit-form">
    <div class="row pt-2">
        <EditFormHeader 
            {entity}
            type="text-group"
            isDirty={dirty}
            isValid={isValid}
            onSave={handleSave}>
        </EditFormHeader>
        <ReadOnlyWhileLive>
        <div class="col-4 px-0">
            <div class="container-fluid">
                <div class="row">
                    <div class="col-12">
                        <div class="d-flex justify-content-between align-items-center">
                            <h6>Text group</h6>
                        </div>
                        <div class="form-floating mb-2">
                            <input 
                                type="text" 
                                class="form-control {dirty && textGroupName.trim() === '' ? 'is-invalid' : ''}" 
                                id="textGroupName" 
                                bind:value={textGroupName}
                                placeholder="Text group name"
                                required>
                            <label for="textGroupName">Unique name <span class="text-danger">*</span></label>
                            {#if dirty && textGroupName.trim() === ''}
                              <div class="invalid-feedback">Name is required</div>
                            {/if}
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <div class="col-8 px-0">
            <div class="container-fluid">
                <div class="row">
                    <div class="col-12">
                        <div class="d-flex justify-content-between align-items-center">
                            <h6>Texts</h6>
                        </div>
                        {#each textsForTextGroup as text, index}
                            <EditTextForm 
                                text={text}
                                onUpdate={(updatedText) => handleTextUpdate(index, updatedText)}
                                onDelete={() => handleTextDelete(index)}
                            />
                        {:else}
                            <div class="alert alert-info">
                                <small>No texts yet. Click "Add Text" to create one.</small>
                            </div>
                        {/each}
                        <div class="d-flex justify-content-start">
                            <button 
                                type="button" 
                                class="btn btn-sm btn-outline-primary"
                                onclick={handleAddText}>
                                Add Text
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        </ReadOnlyWhileLive>
    </div>
</div>
