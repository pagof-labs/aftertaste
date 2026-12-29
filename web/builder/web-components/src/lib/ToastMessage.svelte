<svelte:options customElement="{{
  tag: "bwc-toast-message",
  shadow: "none"
}}" />

<script>
import { flip } from "svelte/animate";
import { fade } from "svelte/transition";
import { toast } from "../../../core/toast.svelte.js";
</script>

<style>
/* At the top right of the page, over the navbar. Only its button takes the clicks, because it covers other buttons: those of
   the navbar and of the title, or of a form */
.toast-place {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 100%;
  pointer-events: none;
  position: fixed;
  right: 0;
  top: 15px;
  width: calc(400px + 1rem); /* with its px-2. Fixed, so that nothing moves when the last message leaves */
  z-index: 1090;
}
.toast {
  font-size: 1rem;
  pointer-events: none;
  width: 100%;
}
.btn-close {
  pointer-events: auto;
}
</style>

<!-- always in the page: the screen readers announce only what changes inside it, and not the other messages again -->
<div class="toast-place px-2" role="status" aria-atomic="false" aria-label="Notifications">
  {#each toast.messages as message (message)}
    <!-- flip takes a message which fades out off the column, so the ones under it move up at once -->
    <div
      class="toast show text-bg-success border-0"
      in:fade={{ duration: 150 }}
      out:fade={{ duration: 400 }}
      animate:flip={{ duration: 300 }}>
      <div class="d-flex align-items-center gap-3 p-3">
        <i class="bi bi-{message.icon} fs-4 lh-1" aria-hidden="true"></i>
        <span class="text-break flex-grow-1">{message.text}</span>
        <button
          type="button"
          class="btn-close btn-close-white flex-shrink-0"
          aria-label="Dismiss"
          onclick={() => toast.dismiss(message)}></button>
      </div>
    </div>
  {/each}
</div>
