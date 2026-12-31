<script>
// How an entry of a status relates to the initial one: see EntryState in pending-changes.svelte.js
// noun: what the entry is, such as "north exit", for the tooltip
let { state = "own", noun = "" } = $props();

const BADGES = $derived({
  inherited: { text: "Inherited", style: "text-bg-secondary", title: `${noun ? `The ${noun}` : "It"} comes from the initial status, and follows its changes` },
  overrides: { text: "Overrides initial", style: "text-bg-warning", title: noun ? `It replaces the ${noun} of the initial status` : "It replaces what the initial status has" },
  negated: { text: "Negated", style: "text-bg-danger", title: noun ? `The ${noun} of the initial status does not apply here` : "What the initial status has does not apply here" }
});
const badge = $derived(BADGES[state]);
</script>

{#if badge}
  <span class="badge {badge.style}" title={badge.title}>{badge.text}</span>
{/if}
