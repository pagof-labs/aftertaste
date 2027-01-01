<script>
import { tick, untrack } from "svelte";
import { STATUS_LINE_PARTS, normalizeStatusLine } from "../../../../../../aftertaste/brew/engine/utils/status-line.js";
import { fillPlaceholders, findUnknownPlaceholders } from "../../../../../../aftertaste/brew/engine/utils/variable-names.js";
import { mainAPI } from "../../../../../main/main-worker.js";
import { getAutomaticVariables } from "../../../../core/automatic-variables.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { entityServices } from "../../../../core/entities/entity-services.js";
import { notifySaved } from "../../../../core/entities/entity-utils.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";

// The texts which the player always sees above the picture. Each one is saved when it loses the focus

const story = $derived(dataMap.get("story") ?? null);
const ownVariables = $derived((dataMap.get("variable") ?? []).toSorted((a, b) => a.name.localeCompare(b.name)));
const automaticVariables = $derived(getAutomaticVariables());
const variables = $derived([...ownVariables, ...automaticVariables]);

const toFields = (statusLine) => Object.fromEntries(STATUS_LINE_PARTS.map((part) => [part, statusLine?.[part] ?? ""]));

let texts = $state(toFields(null));
let known = toFields(null); // the texts as they were last received from the story, or sent to it
const inputs = {};
let lastPart = STATUS_LINE_PARTS[0]; // where the variables are inserted

// The answer of a save can arrive when the author has already changed the text again, e.g. by inserting a variable: only the
// texts without unsaved changes are replaced. The spaces at the end stay, because a variable can follow them
$effect(() => {
  const received = toFields(story?.statusLine);
  untrack(() => {
    for (const part of STATUS_LINE_PARTS) {
      if (texts[part] === known[part] && texts[part].trim() !== received[part]) texts[part] = received[part];
    }
    known = received;
  });
});

const preview = $derived(Object.entries(normalizeStatusLine(texts)));
const previewTexts = $derived(toFields(Object.fromEntries(preview.map(([part, text]) => [part, fillPlaceholders(text, variables)]))));
const unknownNames = $derived(findUnknownPlaceholders(preview.map(([, text]) => text).join(" "), variables));

const save = async () => {
  if (!story || liveMode.isOn) return;
  const statusLine = normalizeStatusLine(texts);
  if (JSON.stringify(statusLine) === JSON.stringify(normalizeStatusLine(known))) return;
  known = { ...texts };
  try {
    await mainAPI.updateStoryDescriptor({ statusLine });
    await entityServices.fetchStory();
    notifySaved();
  } catch (error) {
    console.error("Error saving the status line:", error);
    texts = toFields(story?.statusLine);
    known = { ...texts };
    alert(`Failed to save the status line: ${error.message || error}`);
  }
};

/** Writes a variable at the cursor of the last field which was used */
const insertVariable = async (event) => {
  const name = event.currentTarget.value;
  event.currentTarget.value = "";
  if (!name) return;
  const input = inputs[lastPart];
  const text = texts[lastPart];
  const start = input.selectionStart ?? text.length;
  const end = input.selectionEnd ?? start;
  const placeholder = `{${name}}`;
  texts[lastPart] = text.slice(0, start) + placeholder + text.slice(end);
  await tick();
  input.focus();
  input.setSelectionRange(start + placeholder.length, start + placeholder.length);
};
</script>

<style>
.preview {
  align-items: center;
  background-color: #b0b0b0;
  color: #101010;
  display: grid;
  gap: 10px;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  padding: 2px 10px;
}

.preview span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.preview span:last-child {
  text-align: right;
}
</style>

<div class="row" role="group" aria-label="Status line">
  {#each STATUS_LINE_PARTS as part (part)}
    <div class="col-4">
      <div class="form-floating mb-2">
        <input
          type="text"
          class="form-control"
          id="statusLine-{part}"
          bind:this={inputs[part]}
          bind:value={texts[part]}
          onfocus={() => (lastPart = part)}
          onblur={save}
          autocomplete="off"
          placeholder="Status line, {part}">
        <label for="statusLine-{part}">Status line, {part}</label>
      </div>
    </div>
  {/each}
  <div class="col-12">
    <div class="form-floating mb-2">
      <select class="form-select" id="statusLine-variable" onchange={insertVariable}>
        <option value=""></option>
        {#each ownVariables as { id, name, words } (id)}
          <option value={name}>{name}</option>
          {#if words?.length > 0}
            <option value="{name}:word">{name}:word</option>
          {/if}
        {/each}
        {#if automaticVariables.length > 0}
          <optgroup label="Automatic">
            {#each automaticVariables as { name } (name)}
              <option value={name}>{name}</option>
            {/each}
          </optgroup>
        {/if}
      </select>
      <label for="statusLine-variable">Insert variable</label>
    </div>
    {#if preview.length > 0}
      <div class="preview mb-2" role="group" aria-label="Preview of the status line">
        {#each STATUS_LINE_PARTS as part (part)}
          <span>{previewTexts[part]}</span>
        {/each}
      </div>
    {/if}
    {#if unknownNames.length > 0}
      <div class="small text-warning mb-2">
        No variable has this name: {unknownNames.map((name) => `{${name}}`).join(", ")}
      </div>
    {/if}
    <div class="small text-muted mb-3">
      Always visible in the game, above the picture. Write <code>{"{name}"}</code> to show the value of a variable, and
      <code>{"{name:word}"}</code> to show the words for its value.
    </div>
  </div>
</div>
