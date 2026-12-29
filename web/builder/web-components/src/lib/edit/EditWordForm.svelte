<svelte:options customElement="{{
  tag: "bwc-edit-word-form",
  shadow: "none"
}}" />

<script>
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { hideEditModal } from "../utils.js";
import { setupModalReset } from "./form-utils.js";
import BuilderNotesField from "./BuilderNotesField.svelte";
import EditFormHeader from "./EditFormHeader.svelte";
import WordSynonyms from "./WordSynonyms.svelte";
import { getSynonymError, isNameOfEntity, isSameText } from "./word-synonyms.js";
import { getKindFlags, getKinds } from "../../../../../../aftertaste/brew/engine/adb/word-kinds.js";

let {
  entity = null,
  words = [],
  save = (word, otherOperations) => {}, // the operations are those of saveChanges
  openEntity = (type, entity) => {}
} = $props();

// WordType enum values
const WORD_TYPES = [
  {"value": "name", "label": "name",
    "entity": true, "complement": false, "supplement": false},
  {"value": "_0_action", "label": "_0_action",
    "entity": false, "complement": false, "supplement": false},
  {"value": "_1_action", "label": "_1_action",
    "entity": false, "complement": true, "supplement": false},
  {"value": "_2_action", "label": "_2_action",
    "entity": false, "complement": true, "supplement": true},
  {"value": "_d_action", "label": "_d_action",
    "entity": false, "complement": false, "supplement": false},
  {"value": "number", "label": "number",
    "entity": false, "complement": false, "supplement": false},
  {"value": "preposition", "label": "preposition",
    "entity": false, "complement": false, "supplement": false},
  {"value": "particle", "label": "particle",
    "entity": false, "complement": false, "supplement": false},
  {"value": "direction", "label": "direction",
    "entity": false, "complement": false, "supplement": false},
  {"value": "entity", "label": "entity",
    "entity": true, "complement": false, "supplement": false},
  {"value": "stop_word", "label": "stop_word",
    "entity": false, "complement": false, "supplement": false},
  {"value": "command", "label": "command",
    "entity": false, "complement": false, "supplement": false},
];

// What a name can be of
const KIND_LABELS = { location: "Location", thing: "Thing", character: "Character" };

// WordPosition enum values
const WORD_POSITIONS = [
  "inventory",
  "location"
];

let wordText = $state("");
let wordType = $state("");
let checkedKinds = $state.raw([]); // what the word can name
let wordComplementPosition = $state("");
let wordSupplementPosition = $state("");
let wordCanonicalId = $state("");
let wordReserved = $state(false);
let wordProtected = $state(false);
let wordNotes = $state("");

// The changes of the synonyms, which are saved with the word
let addedSynonyms = $state.raw([]); // words, with their new values. The new ones have temporary ids
let removedSynonymIds = $state.raw([]);
let synonymText = $state(""); // what the user is typing
let lastTemporaryId = 0;

// Discard the unsaved changes when the modal closes: the same entity can be opened again
let resetCount = $state(0);
$effect(() => setupModalReset(() => {
  resetCount++;
}));

$effect(() => {
  resetCount;
  addedSynonyms = [];
  removedSynonymIds = [];
  synonymText = "";
  if (entity) {
    wordText = entity.text || "";
    wordType = entity.type || "";
    checkedKinds = getKinds(entity);
    wordComplementPosition = entity.complementPosition || "";
    wordSupplementPosition = entity.supplementPosition || "";
    wordCanonicalId = entity.CanonicalId ? String(entity.CanonicalId) : "";
    wordReserved = entity.reserved ?? false;
    wordProtected = entity.protected ?? false;
    wordNotes = entity.builder_notes || "";
  } else {
    // Clear all fields when in add mode (entity is null)
    wordText = "";
    wordType = "";
    checkedKinds = [];
    wordComplementPosition = "";
    wordSupplementPosition = "";
    wordCanonicalId = "";
    wordReserved = false;
    wordProtected = false;
    wordNotes = "";
  }
});

let wordTypeInfo = $derived(WORD_TYPES.find(type => type.value === wordType) || WORD_TYPES[0]);

let isProtected = $derived(wordProtected);

// In the order of getKinds
let wordKinds = $derived(wordTypeInfo.entity ? getKinds(getKindFlags(checkedKinds)) : []);

// The word is the name of these entities, which need it
let entityKinds = $derived(getKinds(entity ?? {}).filter((kind) => isNameOfEntity(kind, entity.text)));

// A synonym can name only what its canonical word does
let allowedKinds = $derived(isSynonym ? getKinds(canonicalWord ?? {}) : Object.keys(KIND_LABELS));

const toggleKind = (kind) =>
  (checkedKinds = checkedKinds.includes(kind) ? checkedKinds.filter((other) => other !== kind) : [...checkedKinds, kind]);

/** The synonyms start from what the canonical word can name */
const handleCanonicalChange = () => {
  if (isSynonym && wordType === "name") checkedKinds = getKinds(canonicalWord ?? {});
};

/**
 * Two names can have the same synonym: the game asks the player which one they mean. At least one of the two words must be a
 * synonym, and they must have different canonical words
 */
const isSharedSynonym = (word) => {
  if (wordType !== "name" || word.type !== "name" || word.reserved) return false;
  const canonicalId = wordCanonicalId ? Number(wordCanonicalId) : (entity?.id ?? null);
  const isSynonym = canonicalId !== (entity?.id ?? null);
  return (isSynonym || word.CanonicalId !== word.id) && canonicalId !== word.CanonicalId;
};

// Validation: Text and Type are mandatory, and Text must be unique, except for the synonyms of different names
let textTrimmed = $derived(wordText.trim().toLowerCase());
let duplicateText = $derived(
  textTrimmed !== "" && words.some(word => 
    word.text && word.text.trim().toLowerCase() === textTrimmed &&
    (!entity || word.id !== entity.id) &&
    !isSharedSynonym(word)
  ) || addedSynonyms.some(({ text }) => isSameText(text, wordText))
);
let isValid = $derived(
  wordText.trim() !== "" && 
  wordType !== "" && 
  !duplicateText &&
  !canonicalError
);

let dirty = $derived(
  entity 
    ? (
      addedSynonyms.length > 0 ||
      removedSynonymIds.length > 0 ||
      synonymText.trim() !== "" ||
      wordText !== (entity.text || "") ||
      wordType !== (entity.type || "") ||
      wordKinds.join() !== getKinds(entity).join() ||
      wordComplementPosition !== (entity.complementPosition || "") ||
      wordSupplementPosition !== (entity.supplementPosition || "") ||
      wordCanonicalId !== (entity.CanonicalId ? String(entity.CanonicalId) : "") ||
      wordReserved !== (entity.reserved ?? false) ||
      wordNotes !== (entity.builder_notes || "") ||
      wordProtected !== (entity.protected ?? false)
    )
    : (
      wordText !== "" ||
      wordType !== "" ||
      wordKinds.length > 0 ||
      wordComplementPosition !== "" ||
      wordSupplementPosition !== "" ||
      wordCanonicalId !== "" ||
      wordReserved !== false ||
      wordNotes !== "" ||
      wordProtected !== false
    )
);

// Filter out current word from canonical options (self-referential)
// Also filter to only show "primary" words (not referencing a Canonical word)
// Primary words have CanonicalId === id, while words referencing another canonical have CanonicalId !== id
// Only show words of these types: _d_action, _0_action, _1_action, _2_action, name
// Exclude reserved names (like characterstatus, characteronthing, etc.) but allow reserved action words
const ALLOWED_CANONICAL_TYPES = ['_d_action', '_0_action', '_1_action', '_2_action', 'name'];

let canonicalOptions = $derived.by(() => {
  // Filter to only show "primary" words (CanonicalId === id)
  // Only show words of these types: _d_action, _0_action, _1_action, _2_action, name
  // Exclude reserved names (like characterstatus, characteronthing, etc.) but allow reserved action words
  const primaryWords = words.filter(word => 
    word.CanonicalId === word.id && 
    ALLOWED_CANONICAL_TYPES.includes(word.type) &&
    !(word.reserved && word.type === 'name')
  );
  
  // For self-referential filter: exclude current word UNLESS it's a primary word (CanonicalId === id)
  // This allows primary words to show themselves as selected in the dropdown
  const afterSelfRefFilter = entity && entity.id
    ? primaryWords.filter(word => {
        // Include the current word if it's a primary word (so it can be selected)
        if (word.id === entity.id && entity.CanonicalId === entity.id) {
          return true;
        }
        // Otherwise exclude the current word
        return word.id !== entity.id;
      })
    : primaryWords;

  return afterSelfRefFilter;
});

let isSynonym = $derived(wordCanonicalId !== "" && Number(wordCanonicalId) !== entity?.id);
let canonicalWord = $derived(words.find(({ id }) => id === Number(wordCanonicalId)));

// Including the unsaved changes
let ownSynonyms = $derived(
  entity?.id
    ? [
        ...words.filter(({ id, CanonicalId }) => CanonicalId === entity.id && id !== entity.id && !removedSynonymIds.includes(id)),
        ...addedSynonyms
      ]
    : []
);

// If the word is a synonym, all the others with the same meaning
let shownSynonyms = $derived(
  isSynonym
    ? words.filter(({ id, CanonicalId }) => id !== entity?.id && CanonicalId === Number(wordCanonicalId))
    : ownSynonyms
);

let lostKind = $derived(entityKinds.find((kind) => !allowedKinds.includes(kind)));

// The game does not follow a synonym of a synonym
let canonicalError = $derived(
  isSynonym && ownSynonyms.length > 0 && Number(wordCanonicalId) !== entity?.CanonicalId
    ? "This word has synonyms: remove them before making it a synonym of another one"
    : lostKind
      ? `This word is the name of a ${lostKind}, and "${canonicalWord?.text}" is not`
      : ""
);

let canEditSynonyms = $derived(
  !isSynonym && ALLOWED_CANONICAL_TYPES.includes(wordType) && !(wordReserved && wordType === "name")
);

/** The words which can become synonyms as they are */
let availableWords = $derived(
  entity?.id && canEditSynonyms
    ? words.filter(
        (word) =>
          word.id !== entity.id &&
          !ownSynonyms.some(({ id }) => id === word.id) &&
          (removedSynonymIds.includes(word.id) || !getSynonymError(word, { type: wordType, kinds: wordKinds }, words))
      )
    : []
);

/** What the typed text would add: a word which exists, or a new one if there is none and no error */
let synonymChoice = $derived.by(() => {
  if (!synonymText.trim()) return {};
  if (isSameText(synonymText, wordText)) return { error: "This is the word itself" };
  if (ownSynonyms.some(({ text }) => isSameText(text, synonymText))) return { error: "It is already a synonym" };
  const word = availableWords.find(({ text }) => isSameText(text, synonymText));
  if (word) return { word };
  // names can share a synonym: the game asks the player which one they mean
  const clash = words.find(
    ({ id, text, type, reserved }) =>
      id !== entity?.id && isSameText(text, synonymText) && !(wordType === "name" && type === "name" && !reserved)
  );
  if (!clash) return {};
  const reason = getSynonymError(clash, { type: wordType, kinds: wordKinds }, words);
  return { error: `"${clash.text}" cannot be a synonym: ${reason}` };
});

/** @returns {boolean} false if the text cannot be a synonym */
const handleSynonymAdd = () => {
  if (!synonymText.trim()) return true;
  const { word, error } = synonymChoice;
  if (error) return false;
  if (word && removedSynonymIds.includes(word.id)) {
    removedSynonymIds = removedSynonymIds.filter((id) => id !== word.id);
  } else {
    addedSynonyms = [...addedSynonyms, word ?? { id: --lastTemporaryId, text: synonymText.trim() }];
  }
  synonymText = "";
  return true;
};

const handleSynonymRemove = ({ id }) => {
  if (addedSynonyms.some((word) => word.id === id)) {
    addedSynonyms = addedSynonyms.filter((word) => word.id !== id);
  } else {
    removedSynonymIds = [...removedSynonymIds, id];
  }
};

const getSynonymOperations = () => [
  ...removedSynonymIds.map((id) => {
    const { text } = words.find((word) => word.id === id);
    // the word stays, without a canonical one, unless there is another with the same text: a synonym shared by two names
    return words.some((word) => word.id !== id && isSameText(word.text, text))
      ? { action: "delete", type: "word", id }
      : { action: "save", type: "word", data: { id, CanonicalId: null } };
  }),
  ...addedSynonyms.map(({ id, text }) => ({
    action: "save",
    type: "word",
    data: {
      id,
      CanonicalId: entity.id,
      ...getKindFlags(wordKinds),
      // the game reads those of the typed verb, not of the canonical one
      complementPosition: modifiedEntity.complementPosition,
      supplementPosition: modifiedEntity.supplementPosition,
      ...(id < 0 ? { text, type: modifiedEntity.type } : {})
    }
  }))
];

let modifiedEntity = $derived({
  ...(entity || {}),
  text: wordText,
  type: wordType || null,
  ...getKindFlags(wordKinds),
  complementPosition: wordComplementPosition || null,
  supplementPosition: wordSupplementPosition || null,
  CanonicalId: wordCanonicalId ? Number(wordCanonicalId) : null,
  reserved: wordReserved,
  protected: wordProtected,
  builder_notes: wordNotes
});

/**
 * @param {boolean} close whether to close the modal after saving
 */
const handleSave = async (close) => {
  // the text which was typed, but not added yet
  if (!handleSynonymAdd()) return;
  if (dirty && isValid && modifiedEntity) {
    const success = await save(modifiedEntity, getSynonymOperations());
    if (success && close) {
      hideEditModal();
    }
  }
};
</script>

<div class="container-fluid bwc-edit-form">
  <div class="row pt-2">
    <EditFormHeader 
        {entity}
        type="word"
        isDirty={dirty}
        isValid={isValid}
        isProtected={isProtected}
        onSave={handleSave}>
    </EditFormHeader>
    <ReadOnlyWhileLive>
    <div class="col-12">
      <div class="form-floating mb-2">
        <input 
          type="text" 
          class="form-control {dirty && (wordText.trim() === '' || duplicateText) ? 'is-invalid' : ''}" 
          id="wordText" 
          bind:value={wordText}
          disabled={isProtected}
          placeholder="Word text"
          required>
        <label for="wordText">Text <span class="text-danger">*</span></label>
        {#if dirty && wordText.trim() === ''}
          <div class="invalid-feedback">Text is required</div>
        {:else if dirty && duplicateText}
          <div class="invalid-feedback">A word with this text already exists{wordType === "name" ? ": it can only be a synonym of another name" : ""}</div>
        {/if}
      </div>
    </div>
    <div class="col-6">
      <div class="form-floating mb-2">
        <select 
          class="form-select {dirty && wordType === '' ? 'is-invalid' : ''}" 
          id="wordType" 
          bind:value={wordType}
          disabled={isProtected}
          aria-label="Word type"
          required>
          <option value="">Select a type</option>
          {#each WORD_TYPES as type}
            <option value={type.value}>{type.label}</option>
          {/each}
        </select>
        <label for="wordType">Type <span class="text-danger">*</span></label>
        {#if dirty && wordType === ''}
          <div class="invalid-feedback">Type is required</div>
        {/if}
      </div>
    </div>
    <div class="col-6">
      {#if wordTypeInfo.entity}
      <div class="mb-2 ps-2" role="group" aria-label="Name of">
        <div class="small text-muted">Name of</div>
        {#each Object.entries(KIND_LABELS) as [kind, label] (kind)}
          <div class="form-check form-check-inline me-2">
            <input
              type="checkbox"
              class="form-check-input"
              id="wordKind_{kind}"
              checked={wordKinds.includes(kind)}
              onchange={() => toggleKind(kind)}
              disabled={isProtected || entityKinds.includes(kind) || (!allowedKinds.includes(kind) && !wordKinds.includes(kind))}>
            <label class="form-check-label" for="wordKind_{kind}">{label}</label>
          </div>
        {/each}
      </div>
      {/if}
    </div>
    {#if wordTypeInfo.complement}
    <div class="col-6">
      <div class="form-floating mb-2">
        <select 
          class="form-select" 
          id="wordComplementPosition" 
          bind:value={wordComplementPosition}
          disabled={isProtected}
          aria-label="Complement position">
          <option value="">-</option>
          {#each WORD_POSITIONS as positionValue}
            <option value={positionValue}>{positionValue}</option>
          {/each}
        </select>
        <label for="wordComplementPosition">Complement Position</label>
      </div>
    </div>
    {:else}
    <input type="hidden" name="wordComplementPosition" value="">
    {/if}
    {#if wordTypeInfo.supplement}
    <div class="col-6">
      <div class="form-floating mb-2">
        <select 
          class="form-select" 
          id="wordSupplementPosition" 
          bind:value={wordSupplementPosition}
          disabled={isProtected}
          aria-label="Supplement position">
          <option value="">-</option>
          {#each WORD_POSITIONS as positionValue}
            <option value={positionValue}>{positionValue}</option>
          {/each}
        </select>
        <label for="wordSupplementPosition">Supplement Position</label>
      </div>
    </div>
    {:else}
    <input type="hidden" name="wordSupplementPosition" value="">
    {/if}
    <div class="col-12">
      <div class="form-floating mb-2">
        <select 
          class={["form-select", { "is-invalid": canonicalError }]}
          id="wordCanonicalId" 
          bind:value={wordCanonicalId}
          onchange={handleCanonicalChange}
          disabled={isProtected}
          aria-label="Canonical word">
          <option value="">-</option>
          {#each canonicalOptions as word}
            <option value={String(word.id)}>{word.text || `Word ${word.id}`}</option>
          {/each}
        </select>
        <label for="wordCanonicalId">Canonical</label>
        {#if canonicalError}
          <div class="invalid-feedback">{canonicalError}</div>
        {/if}
        <div class="small text-primary mt-1">If left empty, the word is primary (self-canonical).</div>
      </div>
    </div>
    <div class="col-3">
        <div class="form-group form-check">
            <input
            type="checkbox"
            class="form-check-input"
            id="wordProtected"
            value={true}
            bind:checked={wordProtected}
            aria-label="Protected">
            <label class="form-check-label" for="wordProtected">Protected</label>
        </div>
    </div>
    <div class="col-9">
        <div class="form-group form-check">
            <input
            type="checkbox"
            class="form-check-input"
            id="wordReserved"
            value={true}
            bind:checked={wordReserved}
            disabled={isProtected}
            aria-label="Reserved">
            <label class="form-check-label" for="wordReserved">Reserved</label>
        </div>
    </div>
    <BuilderNotesField id="wordNotes" bind:value={wordNotes} />
    </ReadOnlyWhileLive>
    {#if entity?.id && (canEditSynonyms || shownSynonyms.length > 0)}
    <WordSynonyms
      synonyms={shownSynonyms}
      canonicalId={isSynonym ? Number(wordCanonicalId) : null}
      canEdit={canEditSynonyms}
      suggestions={[...new Set(availableWords.map(({ text }) => text))].sort((a, b) => a.localeCompare(b))}
      bind:text={synonymText}
      error={synonymChoice.error}
      onAdd={handleSynonymAdd}
      onRemove={handleSynonymRemove}
      openWord={(word) => openEntity("word", word)}
    />
    {/if}
  </div>
</div>

