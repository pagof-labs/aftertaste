<svelte:options customElement="{{
  tag: "bwc-location-map",
  shadow: "none"
}}" />

<script>
import { SvelteFlowProvider } from "@xyflow/svelte";
// The page loads only the bundle, so the style of the library is in it as a text
import flowStyle from "@xyflow/svelte/dist/style.css?inline";
import ExitForm from "./ExitForm.svelte";
import LocationMapCanvas from "./LocationMapCanvas.svelte";
import { mapFocus } from "./map-focus.svelte.js";
import { createStoryMap } from "./story-map.js";
import { getStatusTexts } from "../entity-search.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { saveChanges } from "../../../../core/entities/entity-utils.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";

let {
  story = null,
  locations = [],
  locationStatuses = [],
  directions = [],
  words = [],
  characters = [],
  things = [],
  thingStatuses = [],
  characterStatuses = [],
  variables = [],
  edit = (name, type, entity) => {}
} = $props();

const map = $derived(
  createStoryMap({
    story,
    locations,
    locationStatuses,
    directions,
    words,
    characters: liveMode.getWritten("character") ?? characters,
    playedCharacters: liveMode.isOn ? characters : null,
    things,
    variables,
  })
);

// What the search of the map looks in
const searchRows = $derived({
  locations,
  things,
  characters,
  locationStatuses,
  thingStatuses,
  characterStatuses,
  statusTexts: getStatusTexts((type) => dataMap.get(type)),
});

const open = (id, type = "location") => {
  const entity = { location: locations, character: characters, thing: things, variable: variables }[type].find((row) => String(row.id) === String(id));
  if (entity) edit(entity.name, type, entity);
};

const move = (positions) =>
  saveChanges([{ action: "set-location-positions", positions }], "Failed to move the locations");

const moveToLayer = (id, layers) =>
  saveChanges([{ action: "move-location-to-layer", id, layers }], "Failed to move the location");

// While debugging the map follows the main character, as if the user asked to see each location where it goes. If the tab is
// hidden, the last one is shown when it opens
const followedId = $derived(
  liveMode.isOn ? characters.find(({ name }) => name === story?.mainCharacterName)?.LocationId : null
);
let wasFollowing = false;
$effect(() => {
  if (followedId) mapFocus.request = { id: String(followedId) };
  else if (wasFollowing) mapFocus.request = null; // the game ended
  wasFollowing = Boolean(followedId);
});

// The library needs a container with a size, which a hidden tab does not have
let width = $state(0);
let height = $state(0);
let wasShown = $state(false);
$effect(() => {
  if (width > 0) wasShown = true;
});
</script>

<svelte:head>
  <svelte:element this={"style"}>{flowStyle}</svelte:element>
</svelte:head>

<style>
.location-map {
  /* of the connections and of the borders of the locations */
  --line-width: 2px;
  --highlight-width: 4px;
  /* All but the navbar, the title, which is in BuilderEditor.svelte, and the margin of the map */
  height: calc(100vh - 2 * var(--header-height) - 8px);
  min-height: 300px;
}
</style>

{#snippet exitForm(location, direction, close, goTo)}
  <ExitForm {location} {direction} {locations} {locationStatuses} {directions} {words} {close} {goTo} />
{/snippet}

<div class="location-map border rounded overflow-hidden mb-2" bind:clientWidth={width} bind:clientHeight={height}>
  {#if wasShown}
    <SvelteFlowProvider>
      <LocationMapCanvas {map} {searchRows} size={{ width, height }} {open} {move} {moveToLayer} {exitForm} />
    </SvelteFlowProvider>
  {/if}
</div>
