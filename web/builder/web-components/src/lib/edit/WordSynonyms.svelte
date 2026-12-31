<script>
import { liveMode } from "../../../../core/live-mode.svelte.js";
import EntityButton from "../EntityButton.svelte";

// The synonyms of the word of the form, and the field which adds one: a word which exists, or a new one
let {
  synonyms = [], // words. Those which are not saved yet have a negative id
  canonicalId = null, // the canonical word, if it is one of the list: the word of the form is a synonym itself
  canEdit = false,
  suggestions = [], // the texts of the words which can be added
  text = $bindable(""),
  error = "", // why the text cannot be added
  onAdd = () => {},
  onRemove = (word) => {},
  openWord = (word) => {}
} = $props();

const sorted = $derived([...synonyms].sort((a, b) => a.text.localeCompare(b.text)));

const handleKeydown = (e) => {
  if (e.isComposing || e.key !== "Enter") return;
  e.preventDefault();
  onAdd();
};
</script>

<div class="col-12 px-0 mt-2 mb-3">
  <h6 class="mb-1">Synonyms</h6>
  <div class="d-flex flex-wrap gap-1" role="group" aria-label="Synonyms">
    {#each sorted as word (word.id)}
      <div class="d-inline-flex align-items-center">
        <div class="btn-group">
          {#if word.id < 0}
            <EntityButton entity={word} entityType="word" title="Created when the word is saved" />
          {:else}
            <EntityButton entity={word} entityType="word" onclick={() => openWord(word)} />
          {/if}
          {#if canEdit && !word.reserved && !liveMode.isOn}
            <button
              type="button"
              class="btn btn-sm btn-dark px-1"
              style="margin: 1px"
              title="Remove"
              aria-label="Remove synonym {word.text}"
              onclick={() => onRemove(word)}><i class="bi bi-x-lg" aria-hidden="true"></i></button>
          {/if}
        </div>
        {#if word.id === canonicalId}
          <small class="ms-1 text-muted">(canonical)</small>
        {/if}
      </div>
    {:else}
      <small class="text-muted">None</small>
    {/each}
  </div>
  {#if canEdit && !liveMode.isOn}
    <div class={["input-group input-group-sm mt-2", { "has-validation": error }]}>
      <input
        type="text"
        class={["form-control", { "is-invalid": error }]}
        bind:value={text}
        onkeydown={handleKeydown}
        list="wordSynonymSuggestions"
        autocomplete="off"
        aria-label="New synonym"
        placeholder="Choose a word, or type a new one">
      <button type="button" class="btn btn-outline-primary" disabled={!text.trim() || Boolean(error)} onclick={() => onAdd()}>
        Add synonym
      </button>
      {#if error}
        <div class="invalid-feedback">{error}</div>
      {/if}
    </div>
    <datalist id="wordSynonymSuggestions">
      {#each suggestions as suggestion (suggestion)}
        <option value={suggestion}></option>
      {/each}
    </datalist>
  {/if}
</div>
