<svelte:options customElement="{{
  tag: "bwc-edit-story-modal",
  shadow: "none"
}}" />

<script>
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { mainAPI } from "../../../../../main/main-worker.js";
import { entityServices } from "../../../../core/entities/entity-services.js";
import { notifySaved } from "../../../../core/entities/entity-utils.js";
import { hideEditModal } from "../utils.js";
import StatusLineFields from "./StatusLineFields.svelte";

const LOCALES = [
  { value: "ascii", label: "English" },
  { value: "japanese", label: "Japanese" },
];

let { edit = (name, type, entity) => {} } = $props();

const story = $derived(dataMap.get("story") ?? null);
const textGroups = $derived(dataMap.get("text-group") ?? []);
const characters = $derived(dataMap.get("character") ?? []);

let storyTitle = $state("");
let storySubtitle = $state("");
let storyVersion = $state("");
let storyArtifactId = $state("");
let storySaveVersion = $state(0);
let storyAuthor = $state("");
let storyLocale = $state("ascii");
let storyIntro = $state();
let storyMainCharacterName = $state("");

$effect(() => {
  if (story) {
    storyTitle = story.descriptor?.title || "";
    storySubtitle = story.descriptor?.subtitle || "";
    storyVersion = story.descriptor?.version || "";
    storyArtifactId = story.descriptor?.refId?.artifactId || "";
    storySaveVersion = story.descriptor?.refId?.saveVersion || 0;
    storyAuthor = story.descriptor?.author || "";
    storyLocale = story.descriptor?.locale || "ascii";
    storyMainCharacterName = story.mainCharacterName || "";
    if (textGroups.length > 0 && story.introId) {
      storyIntro = textGroups.find((v) => v.id == story.introId) || null;
    } else {
      storyIntro = null;
    }
  } else {
    storyTitle = "";
    storySubtitle = "";
    storyVersion = "";
    storyArtifactId = "";
    storySaveVersion = 0;
    storyAuthor = "";
    storyLocale = "ascii";
    storyMainCharacterName = "";
    storyIntro = null;
  }
});

// The entities which are selected in the fields
const intro = $derived(textGroups.find(({ id }) => id === storyIntro?.id));
const mainCharacter = $derived(characters.find(({ name }) => name === storyMainCharacterName));

const editVerb = $derived(liveMode.isOn ? "View" : "Edit");

/** Opens the form of an entity in place of this panel, which would cover it */
const editInstead = (type, entity) => {
  const panel = document.getElementById("storyModalCanvas");
  panel.addEventListener("hidden.bs.offcanvas", () => edit(entity.name, type, entity), { once: true });
  hideEditModal(panel.id);
};

/** The fields are saved when they lose the focus, and closing the panel with Escape does not move it */
const blurOnHide = (panel) => {
  const blur = () => {
    if (panel.contains(document.activeElement)) document.activeElement.blur();
  };
  panel.addEventListener("hide.bs.offcanvas", blur);
  return () => panel.removeEventListener("hide.bs.offcanvas", blur);
};

const handleMainCharacterChange = async () => {
  if (liveMode.isOn) return;
  const characterName = storyMainCharacterName;
  if (characterName && characterName !== (story?.mainCharacterName || "")) {
    try {
      await mainAPI.setStoryMainCharacter(characterName);
      await entityServices.fetchStory();
      notifySaved();
    } catch (error) {
      console.error("Error setting main character:", error);
      // Revert to original value on error
      storyMainCharacterName = story?.mainCharacterName || "";
      alert(`Failed to set main character: ${error.message || error}`);
    }
  }
}

const handleSaveStoryDescriptor = async (fieldName, fieldValue) => {
  if (!story || liveMode.isOn) {
    return;
  }

  // Check if the value actually changed
  let hasChanged = false;
  let originalValue = null;

  switch (fieldName) {
    case "title":
      hasChanged = storyTitle !== story.descriptor.title;
      originalValue = story.descriptor.title;
      break;
    case "subtitle":
      hasChanged = storySubtitle !== story.descriptor.subtitle;
      originalValue = story.descriptor.subtitle;
      break;
    case "author":
      hasChanged = storyAuthor !== story.descriptor.author;
      originalValue = story.descriptor.author;
      break;
    case "locale":
      originalValue = story.descriptor.locale || "ascii";
      hasChanged = storyLocale !== originalValue;
      break;
    case "version":
      hasChanged = storyVersion !== story.descriptor.version;
      originalValue = story.descriptor.version;
      break;
    case "artifactId":
      hasChanged = storyArtifactId !== story.descriptor.refId.artifactId;
      originalValue = story.descriptor.refId.artifactId;
      break;
    case "saveVersion":
      // the field contains a text after it is edited
      hasChanged = Number(storySaveVersion) !== story.descriptor.refId.saveVersion;
      originalValue = story.descriptor.refId.saveVersion;
      break;
    case "introId":
      const currentIntroId = storyIntro?.id;
      hasChanged = currentIntroId !== story.introId;
      originalValue = story.introId;
      break;
    default:
      return;
  }

  if (!hasChanged) {
    return;
  }

  try {
    const descriptorData = {};
    
    // Only send the field that changed
    switch (fieldName) {
      case "title":
        descriptorData.title = storyTitle;
        break;
      case "subtitle":
        descriptorData.subtitle = storySubtitle;
        break;
      case "author":
        descriptorData.author = storyAuthor;
        break;
      case "locale":
        descriptorData.locale = storyLocale;
        break;
      case "version":
        descriptorData.version = storyVersion;
        break;
      case "artifactId":
        descriptorData.artifactId = storyArtifactId;
        break;
      case "saveVersion":
        descriptorData.saveVersion = Number(storySaveVersion);
        break;
      case "introId":
        descriptorData.introId = storyIntro?.id;
        break;
    }

    await mainAPI.updateStoryDescriptor(descriptorData);

    // each language has its own reserved words
    if (fieldName === "locale") await entityServices.fetchEntities("word");
    await entityServices.fetchStory();
    notifySaved();
  } catch (error) {
    console.error(`Error saving story ${fieldName}:`, error);
    // Revert to original value on error
    switch (fieldName) {
      case "title":
        storyTitle = originalValue;
        break;
      case "subtitle":
        storySubtitle = originalValue;
        break;
      case "author":
        storyAuthor = originalValue;
        break;
      case "locale":
        storyLocale = originalValue;
        break;
      case "version":
        storyVersion = originalValue;
        break;
      case "artifactId":
        storyArtifactId = originalValue;
        break;
      case "saveVersion":
        storySaveVersion = originalValue;
        break;
      case "introId":
        if (textGroups.length > 0 && originalValue) {
          storyIntro = textGroups.find((v) => v.id == originalValue) || null;
        } else {
          storyIntro = null;
        }
        break;
    }
    alert(`Failed to save ${fieldName}: ${error.message || error}`);
  }
}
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

<div class="offcanvas offcanvas-end" tabindex="-1" id="storyModalCanvas" aria-labelledby="storyModalCanvasLabel" {@attach blurOnHide}>
  <div class="offcanvas-header">
    <h5 class="offcanvas-title text-light flex-grow-1" id="storyModalCanvasLabel"><i class="bi bi-file-earmark-zip me-2" aria-hidden="true"></i>Story</h5>
    <button type="button" class="ms-3 btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
  </div>
  <div class="offcanvas-body pt-0 px-1">
    <div class="bwc-edit-form px-0 pt-3">
    <div class="container-fluid">
      <ReadOnlyWhileLive>
      <div class="row">
        <div class="col-12">
          <div class="form-floating mb-2">
            <input type="text" class="form-control" id="title" bind:value="{storyTitle}"
                   onblur={() => handleSaveStoryDescriptor("title", storyTitle)}>
            <label for="title">Title</label>
          </div>
        </div>
        <div class="col-12">
          <div class="form-floating mb-2">
            <input type="text" class="form-control" id="subtitle" bind:value="{storySubtitle}"
                   onblur={() => handleSaveStoryDescriptor("subtitle", storySubtitle)}>
            <label for="subtitle">Subtitle</label>
          </div>
        </div>
        <div class="col-12">
          <div class="form-floating mb-2">
            <input type="text" class="form-control" id="author" bind:value="{storyAuthor}"
                   onblur={() => handleSaveStoryDescriptor("author", storyAuthor)}>
            <label for="author">Author</label>
          </div>
        </div>
        <div class="col-12">
          <div class="form-floating mb-2">
            <select class="form-select" id="locale" aria-label="Language"
                    bind:value={storyLocale}
                    onchange={() => handleSaveStoryDescriptor("locale", storyLocale)}>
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
                      bind:value={storyIntro}
                      onchange={() => handleSaveStoryDescriptor("introId", storyIntro?.id)}>
                {#each textGroups as item}
                  <option value={item}>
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
              <select class="form-select" id="mainCharacter" disabled={liveMode.isOn} aria-label="Main character"
                      bind:value={storyMainCharacterName}
                      onchange={handleMainCharacterChange}>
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
        </div>
      </div>
      <ReadOnlyWhileLive>
      <StatusLineFields />
      <div class="row">
        <div class="col-4">
          <div class="form-floating mb-2">
            <input type="text" class="form-control" id="version" bind:value="{storyVersion}"
                   onblur={() => handleSaveStoryDescriptor("version", storyVersion)}>
            <label for="version">Version</label>
          </div>
        </div>
        <div class="col-4">
          <div class="form-floating mb-2">
            <input type="text" class="form-control" id="artifactId" bind:value="{storyArtifactId}"
                   onblur={() => handleSaveStoryDescriptor("artifactId", storyArtifactId)}>
            <label for="artifactId">Artifact id</label>
          </div>
        </div>
        <div class="col-4">
          <div class="form-floating mb-2">
            <input type="text" class="form-control" id="saveVersion" bind:value="{storySaveVersion}"
                   onblur={() => handleSaveStoryDescriptor("saveVersion", storySaveVersion)}>
            <label for="saveVersion">Save file version</label>
          </div>
        </div>
      </div>
      </ReadOnlyWhileLive>
    </div>
    </div>
  </div>
</div>
