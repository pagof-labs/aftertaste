<script>
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import EntityButton from "../EntityButton.svelte";
import { getAmountsIn } from "../amounts.js";
import { sortEntities } from "../utils.js";

// A list of entities related to the one of the form, which are opened in its place with a click
let {
  title,
  label = title, // for screen readers, if the title is not enough
  type, // e.g. "text-group"
  entities = [],
  amountsIn = null, // the id of a location: the list also has the amounts of the variables which are there, such as coins
  emptyText = "None",
  openEntity = (type, entity) => {},
  draft = null // the values of a new entity of this list. Without them there is no button to add one
} = $props();

const sorted = $derived(sortEntities(entities, type === "word"));
const amounts = $derived(
  getAmountsIn(amountsIn, {
    variables: dataMap.get("variable"),
    characters: dataMap.get("character"),
    story: dataMap.get("story"),
  })
);
</script>

<div class="col-12 mt-2 mb-2">
    <div class="d-flex justify-content-between align-items-center mb-1">
        <h6 class="mb-0">{title}</h6>
        {#if draft && !liveMode.isOn}
            <button
                type="button"
                class="btn btn-sm btn-outline-primary"
                onclick={() => openEntity(type, { ...draft, id: null })}>
                Add {type}
            </button>
        {/if}
    </div>
    <div class="d-flex flex-wrap" role="group" aria-label={label}>
        {#each sorted as entity (entity.id)}
            <EntityButton {entity} entityType={type} onclick={() => openEntity(type, entity)} />
        {/each}
        {#each amounts as { variable, label } (variable.id)}
            <EntityButton entity={variable} entityType="variable" {label} onclick={() => openEntity("variable", variable)} />
        {/each}
        {#if sorted.length === 0 && amounts.length === 0}
            <small class="text-muted">{emptyText}</small>
        {/if}
    </div>
</div>
