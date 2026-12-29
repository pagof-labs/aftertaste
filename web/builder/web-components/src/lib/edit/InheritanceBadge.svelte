<script>
// How an entry of a status relates to the initial one: see EntryState in pending-changes.svelte.js
let { state = "own" } = $props();

const BADGES = {
  inherited: { text: "Inherited", style: "text-bg-secondary", title: "It comes from the initial status, and follows its changes" },
  overrides: { text: "Overrides initial", style: "text-bg-warning", title: "It replaces what the initial status has" },
  negated: { text: "Negated", style: "text-bg-danger", title: "What the initial status has does not apply here" }
};
const badge = $derived(BADGES[state]);
</script>

{#if badge}
  <span class="badge {badge.style}" title={badge.title}>{badge.text}</span>
{/if}
