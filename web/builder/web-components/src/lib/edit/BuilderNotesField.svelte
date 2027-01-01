<script>
import { liveMode } from "../../../../core/live-mode.svelte.js";

// The notes of the author about an entity. The game ignores them, so they can be edited also if the entity is protected.
// While the builder shows a game they are only a text, and nothing if there are none
let {
  id, // of the textarea
  value = $bindable("")
} = $props();
</script>

{#if !liveMode.isOn}
<div class="col-12 mt-2">
    <div class="form-floating mb-2">
        <textarea
            class="form-control"
            {id}
            bind:value
            placeholder="Builder notes"
            style="min-height: 100px;"></textarea>
        <label for={id}>Builder notes</label>
    </div>
</div>
{:else if value.trim()}
<div class="col-12 mt-2" role="group" aria-label="Builder notes">
    <div class="bg-body-tertiary border rounded py-2 mb-2" style="padding-inline: 0.75rem;">
        <div class="small text-muted">Builder notes</div>
        <div class="text-break" style="white-space: pre-wrap;">{value.trim()}</div>
    </div>
</div>
{/if}
