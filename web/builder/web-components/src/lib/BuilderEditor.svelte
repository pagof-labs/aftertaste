<svelte:options customElement="{{
  tag: "bwc-builder-editor",
  shadow: "none"
}}" />

<script>
import {
  fade
} from "svelte/transition";
import { dataMap } from "../../../core/db/data-map.svelte.js";
import { liveMode } from "../../../core/live-mode.svelte.js";
import { storyFile } from "../../../core/story-file.svelte.js";
import { unsavedChanges } from "../../../core/unsaved-changes.svelte.js";
import { canDebug, debugTitle, openDebugModal } from "./debug/open-debug.js";
import { homepage, version } from "../../../../../package.json";

let {
  loading = false,
  saveStory = () => {},
  downloadWebBundle = () => {},
  playStory = () => {},
  edit = (name, type, entity) => {}
} = $props();

const story = $derived(dataMap.get("story") ?? null);
const locations = $derived(dataMap.get("location") ?? []);
const things = $derived(dataMap.get("thing") ?? []);
const characters = $derived(dataMap.get("character") ?? []);
const words = $derived(dataMap.get("word") ?? []);
const textGroups = $derived(dataMap.get("text-group") ?? []);
const variables = $derived(dataMap.get("variable") ?? []);
const locationStatuses = $derived(dataMap.get("location-status") ?? []);
const thingStatuses = $derived(dataMap.get("thing-status") ?? []);
const characterStatuses = $derived(dataMap.get("character-status") ?? []);
const directions = $derived(dataMap.get("location-x-location") ?? []);
const entityFolders = $derived(dataMap.get("entity-folder") ?? []);

const title = $derived(story?.descriptor?.title);
// a new story has no file until it is saved
const fileLabel = $derived(storyFile.name ? ` (${storyFile.name})` : "");

const editStory = () => {
  // @ts-ignore - Bootstrap is available globally
  bootstrap.Offcanvas.getOrCreateInstance("#storyModalCanvas").show();
};

// A debugging session starts from the map, where the game can be followed. Then the user can go to the other tabs
$effect(() => {
  if (liveMode.isOn) bootstrap.Tab.getOrCreateInstance("#bwc-editor-map-tab").show();
});

</script>

<style>
#overlay {
  background-color: #101010;
  position: fixed;
  width: 100%;
  height: 100%;
  z-index: 1000;
  top: 0px;
  left: 0px;
  opacity: 0.7;
}

#overlay>div {
  height: 100%;
}

/* It stays in its place, under the navbar and the margin of the editor (8px), while the page scrolls */
#bwc-editor-tablist {
  position: sticky;
  top: calc(var(--header-height) + 8px);
}

/* As wide as the icons will be: their font can arrive later, and the content would move */
#bwc-editor-tablist .bi {
  display: inline-block;
  width: 1em;
}

/* The title and the tabs take all the space next to the menu, and no more, also if the title is long */
#bwc-editor-content {
  flex: 1;
  min-width: 0;
}

/* It stays under the navbar too. It covers the margin of the editor, where the content would be visible while it scrolls */
#bwc-editor-header {
  position: sticky;
  top: var(--header-height);
  z-index: 10;
  height: var(--header-height);
  margin-top: -8px;
  padding-top: 8px;
  background-color: var(--bs-body-bg);
}

#no-story {
  position: fixed;
  width: 100%;
  height: calc(100vh - var(--header-height));
  z-index: 1000;
  top: var(--header-height);
  left: 0px;
  pointer-events: none;
}

/* Under the menu, and as wide as it is: a longer version, such as a candidate, goes on more lines. It stays above the
   panel of the script: see app.css */
#builder-version {
  position: fixed;
  bottom: calc(var(--script-panel-height, 0px) + 8px);
  left: 8px;
  width: 60px;
  font-size: 0.75rem;
  line-height: 1.2;
  text-align: center;
}

#builder-version a {
  display: block;
  margin-bottom: 4px;
  font-size: 1.25rem;
  color: inherit;
}

#builder-version a:hover {
  color: var(--bs-emphasis-color);
}

.loading {
  filter: blur(4px);
}
</style>

{#if loading}
<div id="overlay" transition:fade={{ duration: 100 }}>
  <div class="d-flex justify-content-center align-items-center">
    <div class="d-flex flex-column align-items-center">
      <div class="spinner-border text-light mb-3" role="status">
        <span class="visually-hidden">Loading...</span>
      </div>
      <p>Loading, please wait...</p>
    </div>
  </div>
</div>
{/if}

{#if story || loading}
<div class={["d-flex", "align-items-start", "mx-2", "mt-2", {loading}]} id="bwc-editor">
  <div class="nav flex-column nav-pills me-2" id="bwc-editor-tablist" role="tablist" aria-orientation="vertical">
    <button class="nav-link active my-3" id="bwc-editor-map-tab" data-bs-toggle="pill" data-bs-target="#bwc-editor-map" type="button" role="tab" aria-controls="bwc-editor-map" aria-selected="true" aria-label="story map">
        <i class="bi bi-map fs-3 fw-bold"></i>
    </button>
    <button class="nav-link my-3" id="bwc-editor-folders-tab" data-bs-toggle="pill" data-bs-target="#bwc-editor-folders" type="button" role="tab" aria-controls="bwc-editor-folders" aria-selected="false" aria-label="story entity folders">
        <i class="bi bi-folder2-open fs-3 fw-bold"></i>
    </button>
    <!--
    <button class="nav-link my-3" id="bwc-editor-lists-tab" data-bs-toggle="pill" data-bs-target="#bwc-editor-lists" type="button" role="tab" aria-controls="bwc-editor-lists" aria-selected="false" aria-label="story entity lists">
        <i class="bi bi-boxes fs-3 fw-bold"></i>
    </button>
    -->
  </div>
  <div id="bwc-editor-content">
    <!-- the title is always on one line: the height of the map depends on it -->
    <div id="bwc-editor-header">
      <div class="d-flex align-items-end gap-3">
        <h1 class={["h4 mb-0 text-truncate", { "text-muted": !title }]} title={(title || "Untitled story") + fileLabel}><i class="bi bi-file-earmark-zip ms-1 me-2"></i>{title || "Untitled story"}{#if fileLabel}<span class="text-muted fw-normal fs-6">{fileLabel}</span>{/if}</h1>
        <div class="d-flex flex-shrink-0 gap-2" role="toolbar" aria-label="Story">
          <button type="button" class="btn btn-sm btn-primary" title="Edit story" aria-label="Edit story" onclick={editStory}>Edit</button>
          <button type="button" class="btn btn-sm btn-outline-primary" disabled={!story} onclick={() => downloadWebBundle()}>Download web bundle</button>
          <button type="button" class="btn btn-sm btn-primary" disabled={!story} onclick={() => playStory()}>Play</button>
          <button type="button" class="btn btn-sm btn-primary" disabled={!story || !canDebug} title={debugTitle} onclick={openDebugModal}>Debug</button>
        </div>
        {#if !loading && unsavedChanges.exist}
          <div class="ms-auto me-3 d-flex flex-shrink-0 align-items-center gap-3" role="group" aria-label="Unsaved changes">
            <small class="text-warning text-nowrap">You have unsaved changes</small>
            <button type="button" class="btn btn-sm btn-primary" onclick={() => saveStory()}>Save to file</button>
          </div>
        {/if}
      </div>
    </div>
    <div class="tab-content" id="bwc-editor-tabContent">
      <div class="tab-pane fade" id="bwc-editor-folders" role="tabpanel" aria-labelledby="bwc-editor-folders-tab" tabindex="0">
        <!-- another story starts without a search -->
        {#key dataMap.version}
          <bwc-entity-tree-view 
            {locations}
            {things}
            {characters}
            {words}
            {textGroups}
            {variables}
            {entityFolders}
            folderExpansion={story?.folderExpansion}
            {loading}
            {edit}
          ></bwc-entity-tree-view>
        {/key}
      </div>
      <div class="tab-pane fade" id="bwc-editor-lists" role="tabpanel" aria-labelledby="bwc-editor-lists-tab" tabindex="0">
        <bwc-entity-card-view
          {locations}
          {things}
          {characters}
          {words}
          {textGroups}
          {variables}
          {loading}
          {edit}
        ></bwc-entity-card-view>
      </div>
      <div class="tab-pane fade show active" id="bwc-editor-map" role="tabpanel" aria-labelledby="bwc-editor-map-tab" tabindex="0">
        <!-- another story has another map -->
        {#key dataMap.version}
          <bwc-location-map {story} {locations} {locationStatuses} {directions} {words} {characters} {things} {thingStatuses} {characterStatuses} {variables} {edit}></bwc-location-map>
        {/key}
      </div>
    </div>
  </div>
</div>
{:else}
<div id="no-story" class="d-flex justify-content-center align-items-center">
  <p>No story loaded</p>
</div>
{/if}

<div id="builder-version" class="text-muted">
  <a href={`${homepage}/tree/${version}`} target="_blank" rel="noopener" title="Aftertaste on GitHub" aria-label="Aftertaste on GitHub"
    ><i class="bi bi-github" aria-hidden="true"></i></a
  >
  v{version}
</div>
