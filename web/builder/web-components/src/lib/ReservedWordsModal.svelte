<svelte:options customElement="{{
  tag: "bwc-reserved-words-modal",
  shadow: "none"
}}" />

<script>
import { onMount } from "svelte";
import { createRow, formatReservedWords, parseReservedWords, validateReservedWords } from "./reserved-words-model.js";

const POSITIONS = ["inventory", "location"];

let {
  // { words, closedSections }: the words used by the engine code
  engineWords = { words: {}, closedSections: [] },
  // returns the contents of reserved.json
  load = async () => "",
  // saves the contents, returns { status: "saved" | "cancelled" | "elsewhere" }
  save = async (contents) => ({ status: "cancelled" }),
} = $props();

let model = $state(null);
let savedContents = $state("");
let message = $state(null); // { type, text }
let isBusy = $state(false);

let contents = $derived(model ? formatReservedWords(model) : "");
let dirty = $derived(contents !== savedContents);
let errors = $derived(model ? validateReservedWords(model) : {});
let isValid = $derived(Object.keys(errors).length === 0);

async function reload() {
  if (isBusy) return;
  isBusy = true;
  message = null;
  try {
    const parsed = parseReservedWords(await load(), engineWords);
    model = parsed;
    savedContents = formatReservedWords(parsed);
  } catch (error) {
    model = null;
    savedContents = "";
    message = { type: "danger", text: `Unable to load the reserved words: ${error.message}` };
  } finally {
    isBusy = false;
  }
}

async function handleSave() {
  if (isBusy || !dirty || !isValid) return;
  isBusy = true;
  message = null;
  const newContents = contents;
  try {
    const { status } = await save(newContents);
    if (status === "saved") {
      savedContents = newContents;
      message = { type: "success", text: "Saved. New stories will use these words." };
    } else if (status === "elsewhere") {
      message = {
        type: "warning",
        text: "resources/brew/reserved.json has not changed: replace it with the file you have just saved, or save again.",
      };
    }
  } catch (error) {
    message = { type: "danger", text: `Unable to save the reserved words: ${error.message}` };
  } finally {
    isBusy = false;
  }
}

function addRow(section) {
  section.rows.push(createRow());
}

function deleteRow(section, row) {
  section.rows = section.rows.filter(({ key }) => key !== row.key);
}

function countErrors(section) {
  return section.rows.filter(({ key }) => errors[key]).length;
}

onMount(() => {
  const element = document.getElementById("reservedWordsModalCanvas");
  // unsaved changes are kept when the panel is closed
  const handleShow = () => {
    if (!dirty) reload();
  };
  element?.addEventListener("show.bs.offcanvas", handleShow);
  return () => element?.removeEventListener("show.bs.offcanvas", handleShow);
});
</script>

<style>
#reservedWordsModalCanvas {
  width: min(1100px, 95vw);
}

.reserved-words-header {
  position: sticky;
  top: 0;
  z-index: 10; /* above the form controls */
  background-color: var(--bs-offcanvas-bg);
}

.word-column {
  width: 10rem;
}

.position-column {
  width: 8rem;
}

.delete-column {
  width: 3rem;
}
</style>

{#snippet positionSelect(row, field, label)}
  <select class="form-select form-select-sm" bind:value={row[field]} disabled={isBusy} aria-label="{label} of {row.text}">
    <option value="">-</option>
    {#each POSITIONS as position}
      <option value={position}>{position}</option>
    {/each}
  </select>
{/snippet}

<div
  class="offcanvas offcanvas-end"
  tabindex="-1"
  id="reservedWordsModalCanvas"
  aria-labelledby="reservedWordsModalCanvasLabel"
>
  <div class="offcanvas-header">
    <h5 class="offcanvas-title text-light" id="reservedWordsModalCanvasLabel">Reserved words</h5>
    <button type="button" class="ms-3 btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
  </div>
  <div class="offcanvas-body pt-0 px-1">
    <div class="bwc-edit-form">
      <div class="reserved-words-header pb-2 mb-2">
        <div class="d-flex justify-content-between align-items-center gap-2">
          <small class="text-warning">{dirty ? "You have unsaved changes" : ""}</small>
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-outline-secondary" disabled={!dirty || isBusy} onclick={reload}>
              Discard changes
            </button>
            <button type="button" class="btn btn-primary" disabled={!dirty || !isValid || isBusy} onclick={handleSave}>
              Save
            </button>
          </div>
        </div>
        {#if message}
          <div class="alert alert-{message.type} py-2 mt-2 mb-0" role="status"><small>{message.text}</small></div>
        {/if}
      </div>

      {#if model}
        <p class="small text-secondary">
          These words are copied into each new story: the stories already saved do not change. Save over
          <code>resources/brew/reserved.json</code>. Separate the synonyms with commas. The words with a lock are used by
          the engine, and cannot be renamed or deleted.
        </p>
        <div class="accordion">
          {#each model.sections as section (section.id)}
            {const errorCount = $derived(countErrors(section))}
            <div class="accordion-item">
              <h2 class="accordion-header">
                <button
                  class="accordion-button collapsed"
                  type="button"
                  data-bs-toggle="collapse"
                  data-bs-target="#reservedWords-{section.id}"
                  aria-expanded="false"
                  aria-controls="reservedWords-{section.id}"
                >
                  {section.title}
                  <span class="badge text-bg-secondary ms-2">{section.rows.length}</span>
                  {#if errorCount > 0}
                    <span class="badge text-bg-danger ms-2">{errorCount} to fix</span>
                  {/if}
                </button>
              </h2>
              <div id="reservedWords-{section.id}" class="accordion-collapse collapse">
                <div class="accordion-body p-2">
                  {#if section.readOnly}
                    <p class="small mb-0">{section.rows.map(({ text }) => text).join(", ")}</p>
                  {:else}
                    {#if section.rows.length > 0}
                      <table class="table table-sm align-middle mb-2">
                        <thead>
                          <tr class="small">
                            <th class="word-column">Word</th>
                            <th>Synonyms</th>
                            {#if section.japanese}<th>Japanese synonyms</th>{/if}
                            {#if section.complement}<th class="position-column">Complement in</th>{/if}
                            {#if section.supplement}<th class="position-column">Supplement in</th>{/if}
                            <th class="delete-column"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {#each section.rows as row (row.key)}
                            <tr>
                              <td>
                                <input
                                  type="text"
                                  class="form-control form-control-sm {errors[row.key] ? 'is-invalid' : ''}"
                                  bind:value={row.text}
                                  disabled={row.locked || isBusy}
                                  aria-label="Word"
                                />
                                {#if errors[row.key]}
                                  <div class="small text-danger">
                                    {#each errors[row.key] as error}<div>{error}</div>{/each}
                                  </div>
                                {/if}
                              </td>
                              <td>
                                <input
                                  type="text"
                                  class="form-control form-control-sm"
                                  bind:value={row.synonyms}
                                  disabled={isBusy}
                                  aria-label="Synonyms of {row.text}"
                                />
                              </td>
                              {#if section.japanese}
                                <td>
                                  <input
                                    type="text"
                                    class="form-control form-control-sm"
                                    lang="ja"
                                    bind:value={row.japanese}
                                    disabled={isBusy}
                                    aria-label="Japanese synonyms of {row.text}"
                                  />
                                </td>
                              {/if}
                              {#if section.complement}
                                <td>{@render positionSelect(row, "complement", "Complement position")}</td>
                              {/if}
                              {#if section.supplement}
                                <td>{@render positionSelect(row, "supplement", "Supplement position")}</td>
                              {/if}
                              <td class="text-center">
                                {#if row.locked}
                                  <i class="bi bi-lock text-secondary" title="Used by the engine"></i>
                                {:else}
                                  <button
                                    type="button"
                                    class="btn btn-sm btn-outline-danger"
                                    disabled={isBusy}
                                    onclick={() => deleteRow(section, row)}
                                    aria-label="Delete {row.text}"
                                  >
                                    <i class="bi bi-trash"></i>
                                  </button>
                                {/if}
                              </td>
                            </tr>
                          {/each}
                        </tbody>
                      </table>
                    {/if}
                    {#if !section.closed}
                      <button
                        type="button"
                        class="btn btn-sm btn-outline-primary"
                        disabled={isBusy}
                        onclick={() => addRow(section)}
                      >
                        <i class="bi bi-plus-lg"></i> Add word
                      </button>
                    {/if}
                  {/if}
                </div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>
