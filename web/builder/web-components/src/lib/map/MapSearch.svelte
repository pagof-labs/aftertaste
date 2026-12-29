<script>
import EntityButton from "../EntityButton.svelte";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { isMainCharacter } from "../utils.js";
import { getSearchLocationId, searchEntities } from "../entity-search.js";
import { getBadgeTooltip, tooltip } from "./tooltip.js";

let {
  rows, // the entities and their statuses: see searchEntities
  query = $bindable(""),
  maxHeight, // in pixels
  isOnMap = (id) => true, // whether the map has the location with this id, which is a string
  goTo = (id) => {},
  edit = (id, type) => {},
} = $props();

const MAX_RESULTS = 50;

let chosen = $state.raw(null); // { type, id }

let input;

/** From the chosen item to the results. It returns false if they are already shown */
export function goBack() {
  if (!chosenEntity) return false;
  chosen = null;
  input.focus(); // the button which had the focus is removed
  return true;
}

const results = $derived(searchEntities(query, rows));
// It can be deleted or changed in the meantime
const chosenEntity = $derived(chosen && rows[`${chosen.type}s`].find(({ id }) => id === chosen.id));
const locationId = $derived(chosenEntity && getSearchLocationId(chosen.type, chosenEntity, rows));
const canGo = $derived(Boolean(locationId) && isOnMap(locationId));

const focusInput = (element) => {
  element.focus();
  element.select();
};

const getTooltip = (type, entity) =>
  getBadgeTooltip({
    name: entity.name,
    isInvisible: type !== "location" && !entity.visible && !isMainCharacter(type, entity, dataMap.get("story")),
    isProtected: entity.protected,
  });
</script>

<style>
.map-search {
  /* on the left of the buttons */
  right: calc(100% + 0.5rem);
  top: 0;
  width: min(320px, 60vw);
}
.results {
  min-height: 0;
  overflow-y: auto;
}
.badge-container {
  display: block;
  max-width: 100%;
}
.badge-container :global(.btn-entity) {
  display: block;
  margin: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

{#snippet badge(type, entity, onclick)}
  <span class="badge-container" {@attach tooltip(getTooltip(type, entity))}>
    <EntityButton {entity} entityType={type} title={null} {onclick} />
  </span>
{/snippet}

<!-- nowheel: the wheel scrolls it, instead of zooming the map -->
<div
  class="map-search nowheel popover position-absolute d-flex flex-column gap-2 p-2 pe-auto"
  style:max-height="{maxHeight}px"
  role="dialog"
  aria-label="Search"
>
  <div class="d-flex gap-2">
    <input
      type="search"
      class="form-control form-control-sm"
      placeholder="Location, thing or character"
      aria-label="Text to search"
      autocomplete="off"
      bind:value={query}
      oninput={() => (chosen = null)}
      bind:this={input}
      {@attach focusInput}
    />
    {#if chosenEntity}
      <button
        type="button"
        class="btn btn-sm btn-outline-light"
        aria-label="Back to the results"
        onclick={goBack}><i class="bi bi-arrow-left" aria-hidden="true"></i></button
      >
    {/if}
  </div>
  {#if chosenEntity}
    <div class="chosen d-flex flex-column align-items-center gap-3 py-2">
      {@render badge(chosen.type, chosenEntity, () => edit(chosen.id, chosen.type))}
      <div class="d-flex gap-2">
        <button type="button" class="btn btn-sm btn-primary" disabled={!canGo} onclick={() => goTo(locationId)}
          >{chosen.type === "location" ? "Go to" : "Go to location"}</button
        >
        <button type="button" class="btn btn-sm btn-outline-primary" onclick={() => edit(chosen.id, chosen.type)}>Edit</button>
      </div>
      {#if !canGo}
        <small class="text-secondary">{locationId ? "Its location is not on the map" : "It is not in a location"}</small>
      {/if}
    </div>
  {:else if query.trim()}
    <div class="results d-flex flex-column gap-2">
      {#each results.slice(0, MAX_RESULTS) as { type, entity } (`${type} ${entity.id}`)}
        <div class="d-flex">{@render badge(type, entity, () => (chosen = { type, id: entity.id }))}</div>
      {:else}
        <small class="text-secondary">Nothing found</small>
      {/each}
      {#if results.length > MAX_RESULTS}
        <small class="text-secondary">{results.length - MAX_RESULTS} more: type a longer text</small>
      {/if}
    </div>
  {/if}
</div>
