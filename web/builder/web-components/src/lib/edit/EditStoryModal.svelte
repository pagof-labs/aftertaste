<svelte:options customElement="{{
  tag: "bwc-edit-story-modal",
  shadow: "none"
}}" />

<script>
import { untrack } from "svelte";
import { STATUS_LINE_PARTS, normalizeStatusLine } from "../../../../../../aftertaste/brew/engine/utils/status-line.js";
import { normalizeStyle } from "../../../../../../aftertaste/brew/engine/utils/story-style.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { mainAPI } from "../../../../../main/main-worker.js";
import { entityServices } from "../../../../core/entities/entity-services.js";
import { notifySaved } from "../../../../core/entities/entity-utils.js";
import { hideEditModal } from "../utils.js";
import EditFormHeader from "./EditFormHeader.svelte";
import FormSection from "./FormSection.svelte";
import FormSections from "./FormSections.svelte";
import GameStyleFields, { toStyleFields } from "./GameStyleFields.svelte";
import { setupModalReset } from "./form-utils.js";
import StatusLineFields from "./StatusLineFields.svelte";

const PANEL_ID = "storyModalCanvas";

const LOCALES = [
  { value: "ascii", label: "English" },
  { value: "japanese", label: "Japanese" },
];

let { edit = (name, type, entity) => {} } = $props();

const story = $derived(dataMap.get("story") ?? null);
const textGroups = $derived(dataMap.get("text-group") ?? []);
const characters = $derived(dataMap.get("character") ?? []);

const saved = $derived.by(() => {
  const { descriptor, introId, mainCharacterName, statusLine, style } = story ?? {};
  return {
    title: descriptor?.title || "",
    subtitle: descriptor?.subtitle || "",
    author: descriptor?.author || "",
    locale: descriptor?.locale || "ascii",
    introId: textGroups.find(({ id }) => id == introId)?.id ?? null,
    mainCharacterName: mainCharacterName || "",
    statusLine: Object.fromEntries(STATUS_LINE_PARTS.map((part) => [part, statusLine?.[part] ?? ""])),
    style: toStyleFields(style),
    version: descriptor?.version || "",
    artifactId: descriptor?.refId?.artifactId || "",
    saveVersion: String(descriptor?.refId?.saveVersion ?? 0),
  };
});

const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let form = $state(untrack(() => structuredClone(saved)));
let known = untrack(() => saved); // the values as they were last received from the story

// The story can change while the form has unsaved edits, e.g. if the author writes during a save: only the other fields follow it
$effect(() => {
  const received = saved;
  untrack(() => {
    for (const key of Object.keys(received)) {
      if (isSame(form[key], known[key])) form[key] = structuredClone(received[key]);
    }
    known = received;
  });
});

// They can change whenever the form of a location is saved, so they are counted each time the panel opens
let otherImages = $state(0);
$effect(() => {
  const panel = document.getElementById(PANEL_ID);
  const count = async () => {
    try {
      otherImages = await mainAPI.countOtherImages();
    } catch (error) {
      console.error("Error counting the images:", error);
    }
  };
  panel.addEventListener("show.bs.offcanvas", count);
  return () => panel.removeEventListener("show.bs.offcanvas", count);
});

// Discard the unsaved changes when the panel closes
$effect(() => setupModalReset(() => (form = structuredClone(saved)), PANEL_ID));

/** The values as they are saved */
const toData = (fields) => ({
  ...fields,
  statusLine: normalizeStatusLine(fields.statusLine),
  style: normalizeStyle(fields.style),
  saveVersion: Number(fields.saveVersion),
});

// Only the fields which are different
const changes = $derived.by(() => {
  const before = toData(saved);
  return Object.fromEntries(Object.entries(toData(form)).filter(([key, value]) => !isSame(value, before[key])));
});
const isDirty = $derived(Object.keys(changes).length > 0);
const isMainCharacterMissing = $derived(changes.mainCharacterName === "");
const isSaveVersionWrong = $derived("saveVersion" in changes && !/^\d+$/.test(form.saveVersion.trim()));

// The entities which are selected in the fields
const intro = $derived(textGroups.find(({ id }) => id === form.introId));
const mainCharacter = $derived(characters.find(({ name }) => name === form.mainCharacterName));

const editVerb = $derived(liveMode.isOn ? "View" : "Edit");

/** Opens the form of an entity in place of this panel, which would cover it, unless the user wants to keep the unsaved changes */
const editInstead = (type, entity) => {
  const panel = document.getElementById(PANEL_ID);
  hideEditModal(PANEL_ID);
  if (!panel.classList.contains("hiding")) return; // cancelled
  panel.addEventListener("hidden.bs.offcanvas", () => edit(entity.name, type, entity), { once: true });
};

const handleSave = async (close) => {
  if (!story || liveMode.isOn) return;
  const data = $state.snapshot(changes);
  try {
    await mainAPI.updateStoryDescriptor(data);
    // each language has its own reserved words
    if (data.locale) await entityServices.fetchEntities("word");
    await entityServices.fetchStory();
    notifySaved();
  } catch (error) {
    console.error("Error saving the story:", error);
    alert(`Failed to save the story: ${error.message || error}`);
    return;
  }
  if (close) hideEditModal(PANEL_ID);
};
</script>

<style>
#storyModalCanvas {
  width: 40vw;
}
</style>

<!-- it only navigates, so it works also while the builder shows a game -->
{#snippet editButton(type, entity, label)}
  <button
    type="button"
    class="btn btn-primary"
    title="{editVerb} {label}"
    aria-label="{editVerb} {label}"
    disabled={!entity}
    onclick={() => editInstead(type, entity)}
    ><i class="bi {liveMode.isOn ? 'bi-eye' : 'bi-pencil'}" aria-hidden="true"></i></button
  >
{/snippet}

<div class="offcanvas offcanvas-end" tabindex="-1" id="storyModalCanvas" aria-labelledby="storyModalCanvasLabel">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title text-light flex-grow-1" id="storyModalCanvasLabel"><i class="bi bi-file-earmark-zip me-2" aria-hidden="true"></i>Story</h5>
    <!-- the buttons are put here: see EditFormHeader -->
    <div id="storyFormActions"></div>
    <button type="button" class="ms-3 btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
  </div>
  <div class="offcanvas-body pt-0 px-1">
    <div class="bwc-edit-form px-0 pt-3">
    <div class="container-fluid">
      <EditFormHeader
        modalId={PANEL_ID}
        actionsId="storyFormActions"
        {isDirty}
        isValid={!isMainCharacterMissing && !isSaveVersionWrong}
        onSave={handleSave} />
      <ReadOnlyWhileLive>
      <div class="row">
        <div class="col-12">
          <div class="form-floating mb-2">
            <input type="text" class="form-control" id="title" bind:value={form.title}>
            <label for="title">Title</label>
          </div>
        </div>
        <div class="col-12">
          <div class="form-floating mb-2">
            <input type="text" class="form-control" id="subtitle" bind:value={form.subtitle}>
            <label for="subtitle">Subtitle</label>
          </div>
        </div>
        <div class="col-12">
          <div class="form-floating mb-2">
            <input type="text" class="form-control" id="author" bind:value={form.author}>
            <label for="author">Author</label>
          </div>
        </div>
        <div class="col-12">
          <div class="form-floating mb-2">
            <select class="form-select" id="locale" aria-label="Language"
                    bind:value={form.locale}>
              {#each LOCALES as { value, label }}
                <option {value}>{label}</option>
              {/each}
            </select>
            <label for="locale">Language</label>
          </div>
        </div>
      </div>
      </ReadOnlyWhileLive>
      <!-- not in ReadOnlyWhileLive, which would disable the buttons too -->
      <div class="row">
        <div class="col-12">
          <div class="input-group mb-2">
            <div class="form-floating">
              <select class="form-select" id="intro" disabled={liveMode.isOn} aria-label="Floating label select example"
                      bind:value={form.introId}>
                {#each textGroups as item}
                  <option value={item.id}>
                    {item.name}
                  </option>
                {/each}
              </select>
              <label for="intro">Intro</label>
            </div>
            {@render editButton("text group", intro, "intro")}
          </div>
        </div>
        <div class="col-12">
          <div class="input-group mb-2">
            <div class="form-floating">
              <select class={["form-select", { "is-invalid": isMainCharacterMissing }]} id="mainCharacter" disabled={liveMode.isOn} aria-label="Main character"
                      bind:value={form.mainCharacterName}>
                <option value="">-- Select Main Character --</option>
                {#each characters as character}
                  <option value={character.name}>
                    {character.name}
                  </option>
                {/each}
              </select>
              <label for="mainCharacter">Main Character</label>
            </div>
            {@render editButton("character", mainCharacter, "main character")}
          </div>
          {#if isMainCharacterMissing}
            <div class="small text-danger mb-2">A main character is required</div>
          {/if}
        </div>
      </div>
      <ReadOnlyWhileLive>
      <StatusLineFields bind:texts={form.statusLine} style={form.style} />
      <div class="row">
        <div class="col-4">
          <div class="form-floating mb-2">
            <input type="text" class="form-control" id="version" bind:value={form.version}>
            <label for="version">Version</label>
          </div>
        </div>
        <div class="col-4">
          <div class="form-floating mb-2">
            <input type="text" class="form-control" id="artifactId" bind:value={form.artifactId}>
            <label for="artifactId">Artifact id</label>
          </div>
        </div>
        <div class="col-4">
          <div class="form-floating mb-2">
            <input type="text" class={["form-control", { "is-invalid": isSaveVersionWrong }]} id="saveVersion" bind:value={form.saveVersion}>
            <label for="saveVersion">Save file version</label>
            {#if isSaveVersionWrong}
              <div class="invalid-feedback">A whole number is required</div>
            {/if}
          </div>
        </div>
      </div>
      </ReadOnlyWhileLive>
      <FormSections>
        <FormSection title="Style of the game">
          <GameStyleFields bind:fields={form.style} title={form.title} {otherImages} />
        </FormSection>
      </FormSections>
    </div>
    </div>
  </div>
</div>
