<script>
import { liveMode } from "../../../../core/live-mode.svelte.js";
import EntityButton from "../EntityButton.svelte";
import { sortEntities } from "../utils.js";

// The words which have the one of the form as a synonym, and the field which adds another
let {
  title,
  names = [], // the canonical words
  options = [], // those which can be added
  canEdit = false,
  addLabel = "Add a name",
  error = "", // why no word can be added
  onAdd = (id) => {},
  onRemove = (id) => {},
  openWord = (word) => {}
} = $props();

const canChange = $derived(canEdit && !liveMode.isOn);

const handleChange = ({ currentTarget }) => {
  onAdd(Number(currentTarget.value));
  currentTarget.value = "";
};
</script>

<div class="col-12 px-0 mt-2 mb-3">
  <h6 class="mb-1">{title}</h6>
  <div class="d-flex flex-wrap gap-1" role="group" aria-label={title}>
    {#each sortEntities(names, true) as word (word.id)}
      <div class="btn-group">
        <EntityButton entity={word} entityType="word" onclick={() => openWord(word)} />
        {#if canChange}
          <button
            type="button"
            class="btn btn-sm btn-dark px-1"
            style="margin: 1px"
            title="Remove"
            aria-label="Remove name {word.text}"
            onclick={() => onRemove(word.id)}><i class="bi bi-x-lg" aria-hidden="true"></i></button>
        {/if}
      </div>
    {:else}
      <small class="text-muted">None</small>
    {/each}
  </div>
  {#if canChange && error}
    <small class="text-muted">{error}</small>
  {:else if canChange && options.length > 0}
    <select class="form-select form-select-sm mt-2" aria-label={addLabel} onchange={handleChange}>
      <option value="">{addLabel}…</option>
      {#each sortEntities(options, true) as word (word.id)}
        <option value={String(word.id)}>{word.text}</option>
      {/each}
    </select>
  {/if}
</div>
