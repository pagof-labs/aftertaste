<script>
let {
  name = null, // of the script, or null to ask nothing
  isBusy = false,
  canCancel = true, // whether the session can go on
  save = () => {},
  discard = () => {},
  cancel = () => {},
} = $props();

/**
 * Also for Escape, which goes on without saving if the session is over. An open form would take the focus: see ScriptPanel
 */
const attach = (node) => {
  const close = canCancel ? cancel : discard;
  const stop = (event) => event.stopPropagation();
  node.addEventListener("focusin", stop);
  // @ts-ignore - Bootstrap is available globally
  const modal = new bootstrap.Modal(node, { backdrop: "static" });
  node.addEventListener("hide.bs.modal", close);
  modal.show();
  return () => {
    node.removeEventListener("focusin", stop);
    node.removeEventListener("hide.bs.modal", close);
    modal.hide();
    modal.dispose();
  };
};
</script>

{#if name !== null}
  <!-- without a transition, or it could be removed in the middle of it -->
  <div class="modal" tabindex="-1" aria-labelledby="saveScriptLabel" {@attach attach}>
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content">
        <div class="modal-header">
          <h5 class="modal-title" id="saveScriptLabel">Save the script?</h5>
        </div>
        <div class="modal-body">
          <p><strong class="text-break">{name}</strong> has unsaved changes.</p>
          <p class="mb-0 text-muted">If you do not save them, they will still be in the window of "Debug" the next time.</p>
        </div>
        <div class="modal-footer">
          {#if canCancel}
            <button type="button" class="btn btn-outline-light me-auto" disabled={isBusy} onclick={cancel}>Cancel</button>
          {/if}
          <button type="button" class="btn btn-outline-light" disabled={isBusy} onclick={discard}>Don't save</button>
          <button type="button" class="btn btn-primary" disabled={isBusy} onclick={save}>Save</button>
        </div>
      </div>
    </div>
  </div>
{/if}
