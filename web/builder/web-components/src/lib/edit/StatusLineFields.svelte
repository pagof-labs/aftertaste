<script>
import { tick } from "svelte";
import { STATUS_LINE_PARTS, normalizeStatusLine } from "../../../../../../aftertaste/brew/engine/utils/status-line.js";
import { fillPlaceholders, findUnknownPlaceholders } from "../../../../../../aftertaste/brew/engine/utils/variable-names.js";
import { getAutomaticVariables } from "../../../../core/automatic-variables.js";
import { toCssVariables } from "../../../../../common/game-style.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";

// The texts which the player always sees above the picture. The form of the story saves them
let {
  texts = $bindable(), // a text for each part, also if it is empty
  style = {} // of the game, for the preview
} = $props();

const setVariables = (node) => {
  for (const [name, value] of Object.entries(toCssVariables(style))) node.style.setProperty(name, value);
};

const ownVariables = $derived((dataMap.get("variable") ?? []).toSorted((a, b) => a.name.localeCompare(b.name)));
const automaticVariables = $derived(getAutomaticVariables());
const variables = $derived([...ownVariables, ...automaticVariables]);

const toFields = (statusLine) => Object.fromEntries(STATUS_LINE_PARTS.map((part) => [part, statusLine?.[part] ?? ""]));

const inputs = {};
let lastPart = STATUS_LINE_PARTS[0]; // where the variables are inserted

const preview = $derived(Object.entries(normalizeStatusLine(texts)));
const previewTexts = $derived(toFields(Object.fromEntries(preview.map(([part, text]) => [part, fillPlaceholders(text, variables)]))));
const unknownNames = $derived(findUnknownPlaceholders(preview.map(([, text]) => text).join(" "), variables));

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
  background-color: var(--game-status-background);
  color: var(--game-status-text);
  display: grid;
  font-family: var(--game-font);
  font-size: var(--game-font-size);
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
            {#each automaticVariables as { name, words } (name)}
              <option value={name}>{name}</option>
              {#if words?.length > 0}
                <option value="{name}:word">{name}:word</option>
              {/if}
            {/each}
          </optgroup>
        {/if}
      </select>
      <label for="statusLine-variable">Insert variable</label>
    </div>
    {#if preview.length > 0}
      <div class="preview mb-2" role="group" aria-label="Preview of the status line" {@attach setVariables}>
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
