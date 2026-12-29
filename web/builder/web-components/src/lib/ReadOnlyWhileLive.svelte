<script>
import { liveMode } from "../../../core/live-mode.svelte.js";

// Disables all the fields and the buttons which it contains, while the builder shows a game. What only navigates, such as the
// buttons which expand a section, must be outside. It has no box of its own, so it can be anywhere in a layout
let { children } = $props();
</script>

<fieldset style="display: contents" disabled={liveMode.isOn}>{@render children()}</fieldset>
