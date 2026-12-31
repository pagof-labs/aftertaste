<script>
import DirectionButton from "./DirectionButton.svelte";

// Only the buttons of the directions, placed as in EditLocationStatusDirectionsForm. The properties are those of the buttons
let props = $props();
</script>

<style>
.compass {
  display: grid;
  grid-template-areas:
    "NW N NE"
    "W U E"
    "W D E"
    "SW S SE";
  gap: 0.25rem;
  justify-content: center;
  align-items: center;
}
</style>

<div class="compass p-2" role="group" aria-label="Connected locations">
  {#each ["NW", "N", "NE", "W", "U", "D", "E", "SW", "S", "SE"] as name (name)}
    <div class="d-flex" style:grid-area={name}>
      <DirectionButton {...props} {name} label={{ U: "UP", D: "DOWN" }[name] ?? name} />
    </div>
  {/each}
</div>
