<script>
import DirectionButton from "./DirectionButton.svelte";

// The buttons of the directions as small arrows, placed as in EditLocationStatusDirectionsForm. It is over the title of that
// section. The properties are those of the buttons
let { statusId, locationId, locations, words, openEntity } = $props();

// Each one has also a "-fill" version, for the mouse
const ICONS = {
  NW: "bi-arrow-up-left-square",
  N: "bi-arrow-up-square",
  NE: "bi-arrow-up-right-square",
  W: "bi-arrow-left-square",
  U: "bi-caret-up-square",
  D: "bi-caret-down-square",
  E: "bi-arrow-right-square",
  SW: "bi-arrow-down-left-square",
  S: "bi-arrow-down-square",
  SE: "bi-arrow-down-right-square",
};
</script>

<style>
.compass {
  display: grid;
  grid-template-areas:
    "NW N NE"
    "W U E"
    "W D E"
    "SW S SE";
  grid-template-columns: repeat(3, 1.4rem);
  grid-template-rows: repeat(4, 0.9rem);
}
</style>

<div class="compass" role="group" aria-label="Connected locations">
  {#each Object.entries(ICONS) as [name, icon] (name)}
    <div class="d-flex" style:grid-area={name}>
      <DirectionButton {name} {icon} {statusId} {locationId} {locations} {words} {openEntity} />
    </div>
  {/each}
</div>
