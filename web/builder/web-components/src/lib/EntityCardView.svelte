<svelte:options customElement="{{
  tag: "bwc-entity-card-view",
  shadow: "none"
}}" />

<script>
import EntityListCard from "./EntityListCard.svelte";
import { onMount } from 'svelte';
import { createReactivePreference } from './preferences-reactive.js';
import { getHiddenLocationIds } from '../../../../../aftertaste/brew/engine/adb/containers.js';

let {
  loading = false,
  locations = [],
  things = [],
  characters = [],
  words = [],
  textGroups = [],
  variables = [],
  edit = (name, type, entity) => {}
} = $props();

// Preference for showing inventory locations
let showInventoryLocations = $state(false);

// Set up reactive preference
const showInventoryLocationsPref = createReactivePreference(
  "builder.show-inventory-locations",
  false,
  (value) => { showInventoryLocations = value; }
);

// Preference for showing reserved words
let showReservedWords = $state(false);

// Set up reactive preference
const showReservedWordsPref = createReactivePreference(
  "builder.show-reserved-words",
  false,
  (value) => { showReservedWords = value; }
);

// Preference for showing protected words
let showProtectedWords = $state(false);

// Set up reactive preference
const showProtectedWordsPref = createReactivePreference(
  "builder.show-protected-words",
  false,
  (value) => { showProtectedWords = value; }
);

// Initialize preference on mount
onMount(() => {
  showInventoryLocationsPref.setup();
  showReservedWordsPref.setup();
  showProtectedWordsPref.setup();
  return () => {
    showInventoryLocationsPref.cleanup();
    showReservedWordsPref.cleanup();
    showProtectedWordsPref.cleanup();
  };
});

// Filter function for the inventories and the contents of the things
const hiddenIds = $derived(getHiddenLocationIds(characters, things));
const isHiddenLocation = ({ id }) => hiddenIds.has(id);

// Filter locations based on preference
const filteredLocations = $derived.by(() => {
  const locationsArray = Array.isArray(locations) ? locations : [];
  if (showInventoryLocations) {
    return locationsArray;
  }
  return locationsArray.filter(loc => !isHiddenLocation(loc));
});

const locationEdit = (entity) => {
  edit(entity.name, "location", entity);
}

const locationAdd = () => {
  edit("", "location", null);
}

const thingEdit = (entity) => {
  edit(entity.name, "thing", entity);
}

const thingAdd = () => {
  edit("", "thing", null);
}

const characterEdit = (entity) => {
  edit(entity.name, "character", entity);
}

const characterAdd = () => {
  edit("", "character", null);
}

const wordEdit = (entity) => {
  edit(entity.text, "word", entity);
}

const wordAdd = () => {
  edit("", "word", null);
}

// A word which is both reserved and protected is shown only if both preferences are enabled
const wordFilter = (entity) =>
  (showReservedWords || !entity.reserved) && (showProtectedWords || !entity.protected);

const textgroupEdit = (entity) => {
  edit(entity.name, "text group", entity);
}

const textgroupAdd = () => {
  edit("", "text group", null);
}

const variableEdit = (entity) => {
  edit(entity.name, "variable", entity);
}

const variableAdd = () => {
  edit("", "variable", null);
}
</script>

<div class="container-fluid">
  <div class="row">
    <div class="col-3">
      <EntityListCard collectionLabel="Locations"
                      entityLabel="Location"
                      entityType="location"
                      entities={filteredLocations}
                      {loading}
                      edit={locationEdit}
                      add={locationAdd} />
    </div>
    <div class="col-6">
      <EntityListCard collectionLabel="Things"
                      entityLabel="Thing"
                      entityType="thing"
                      entities={things}
                      {loading}
                      edit={thingEdit}
                      add={thingAdd} />
    </div>
    <div class="col-3">
      <EntityListCard collectionLabel="Characters"
                      entityLabel="Character"
                      entityType="character"
                      entities={characters}
                      {loading}
                      edit={characterEdit}
                      add={characterAdd} />
    </div>
    <div class="col-6">
      <EntityListCard collectionLabel="Words"
                      entityLabel="Word"
                      entityType="word"
                      entities={words}
                      {loading}
                      name={entity => entity.text}
                      edit={wordEdit}
                      add={wordAdd}
                      filter={wordFilter} />
    </div>
    <div class="col-3">
      <EntityListCard collectionLabel="Text groups"
                      entityLabel="Text group"
                      entityType="text-group"
                      entities={textGroups}
                      {loading}
                      edit={textgroupEdit}
                      add={textgroupAdd} />
    </div>
    <div class="col-3">
      <EntityListCard collectionLabel="Variables"
                      entityLabel="Variable"
                      entityType="variable"
                      entities={variables}
                      {loading}
                      edit={variableEdit}
                      add={variableAdd} />
    </div>
  </div>
</div>

