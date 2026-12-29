<svelte:options customElement="{{
  tag: "bwc-color-reference-modal",
  shadow: "none"
}}" />

<script>
import EntityButton from "./EntityButton.svelte";
import { NEUTRAL_COLOR, STATUS_COLORS } from "./map/map-model.js";

// Nothing here has a color of its own: they are those of the badges, of the map and of Bootstrap
const ENTITIES = [
  { type: "location", label: "Location" },
  { type: "location", label: "Protected location", state: { protected: true } },
  { type: "thing", label: "Thing" },
  { type: "character", label: "Character" },
  { type: "word", label: "Word" },
  { type: "word", label: "Protected word", state: { protected: true } },
  { type: "word", label: "Reserved word", state: { reserved: true } },
  { type: "text-group", label: "Text group" },
  { type: "variable", label: "Variable" },
];

const STATUSES = [
  ...STATUS_COLORS.map((color, index) => ({ color, label: index === 0 ? "Initial" : `Other status ${index}` })),
  { color: NEUTRAL_COLOR, label: "Exit in all the statuses" },
];

const THEME = [
  { color: "var(--bs-primary)", label: "Main actions, such as saving or adding" },
  { color: "var(--bs-secondary)", label: "Secondary actions, and what is inherited" },
  { color: "var(--bs-success)", label: "Confirmations, and what is possible" },
  { color: "var(--bs-danger)", label: "Deletions, errors, and what is not possible or negated" },
  { color: "var(--bs-warning)", label: "What overrides the initial status, and finales" },
  { color: "var(--bs-info)", label: "Unsaved changes, transitions, and what is important" },
  { color: "var(--bs-light)", label: "Titles, and what is under the mouse on the map" },
];

let panel;
// The contents are created when the panel is opened: their icons would delay the loading of the page
let wasOpened = $state(false);

$effect(() => {
  panel.addEventListener("show.bs.offcanvas", () => (wasOpened = true), { once: true });
});
</script>

<style>
#colorReferenceModalCanvas {
  width: min(640px, 95vw);
}

.swatches {
  display: grid;
  gap: 0.5rem 1rem;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}

.swatch {
  border: 1px solid var(--bs-border-color);
  border-radius: 4px;
  flex-shrink: 0;
  height: 1.5rem;
  width: 2.5rem;
}
</style>

{#snippet swatches(title, colors, description = "")}
  <section class="mb-4" aria-label={title}>
    <h6>{title}</h6>
    {#if description}<p class="small text-muted mb-2">{description}</p>{/if}
    <ul class="swatches">
      {#each colors as { color, label } (color)}
        <li class="d-flex align-items-center gap-2">
          <span class="swatch" style:background-color={color}></span>
          <small class="lh-sm">{label}</small>
        </li>
      {/each}
    </ul>
  </section>
{/snippet}

<div
  class="offcanvas offcanvas-end"
  tabindex="-1"
  id="colorReferenceModalCanvas"
  aria-labelledby="colorReferenceModalCanvasLabel"
  bind:this={panel}
>
  <div class="offcanvas-header">
    <h5 class="offcanvas-title text-light" id="colorReferenceModalCanvasLabel">Color reference</h5>
    <button type="button" class="ms-3 btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
  </div>
  <div class="offcanvas-body pt-0 px-1">
    <div class="bwc-edit-form">
      {#if wasOpened}
        <section class="mb-4" aria-label="Entities">
          <h6>Entities</h6>
          <p class="small text-muted mb-2">
            Each type has its color. The yellow text is for what is protected: it cannot be edited or deleted until "Protected"
            is turned off. The words in gray are reserved: they are built in, and the same in all the stories.
          </p>
          <div>
            {#each ENTITIES as { type, label, state } (label)}
              <EntityButton entity={{ name: label, ...state }} entityType={type} title={null} />
            {/each}
          </div>
        </section>
        {@render swatches(
          "Statuses on the map",
          STATUSES,
          "Each location gives these colors to its statuses, in order, and starts again after the last one. All location possess an initial status, which is always given the same color."
        )}
        {@render swatches("Buttons and messages", THEME)}
      {/if}
    </div>
  </div>
</div>
