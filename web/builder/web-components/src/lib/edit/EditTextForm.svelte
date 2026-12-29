<svelte:options customElement="{{
  tag: "bwc-edit-text-form",
  shadow: "none"
}}" />

<script>
let {
  text = null,
  onUpdate = () => {},
  onDelete = () => {}
} = $props();

let textContent = $state("");
let textId = $state("");
let textPosition = $state(0);

$effect(() => {
  if (text) {
    textContent = text.text || "";
    textId = text.id ?? null;
    textPosition = text.position ?? 0;
  }
});

const handleTextChange = () => {
  onUpdate({
    id: textId ?? null,
    text: textContent,
    position: textPosition
  });
};
</script>

<div class="mb-3">
    <input type="hidden" value={textId} />
    <input type="hidden" value={textPosition} />
    <div class="d-flex justify-content-between align-items-start mb-2">
        <div class="form-floating flex-grow-1 me-3">
            <textarea 
                class="form-control" 
                id="textContent_{textId ?? `new_${textPosition}`}"
                bind:value={textContent}
                oninput={handleTextChange}
                placeholder="Text content"
                style="min-height: 120px;">
            </textarea>
            <label for="textContent_{textId ?? `new_${textPosition}`}">Text</label>
        </div>
        <button 
        type="button" 
        class="btn btn-sm btn-outline-danger"
        onclick={() => onDelete()}>
        Delete
        </button>
    </div>
</div>

