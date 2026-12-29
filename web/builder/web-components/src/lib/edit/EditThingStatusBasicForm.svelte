<script>
import { onMount } from "svelte";
import { isUnsavedStatusId } from './form-utils.js';

let {
  statusLabel = $bindable(""),
  statusDescription = $bindable(""),
  statusId = null,
  labelError = "", // what is wrong with the label, if anything
  focusLabel = false, // whether to focus the label when the form appears
  onStatusChange = () => {}
} = $props();

let labelInput;

onMount(() => {
  if (focusLabel) labelInput.focus();
});
</script>

<div class="row">
    <div class="col-3 mb-2 pe-1">
        <div class="form-floating">
            <input 
                type="text" 
                class="form-control {labelError ? 'is-invalid' : ''}" 
                id="statusLabel_{statusId || 'new'}"
                bind:this={labelInput}
                bind:value={statusLabel}
                oninput={(e) => onStatusChange()}
                placeholder="Status label"
                disabled={statusLabel == "initial" && !isUnsavedStatusId(statusId)}>
            <label for="statusLabel_{statusId || 'new'}">Label</label>
            {#if labelError}
                <div class="invalid-feedback">{labelError}</div>
            {/if}
        </div>
    </div>
    <div class="col-9 mb-0 ps-1">
        <div class="form-floating">
            <textarea 
                class="form-control" 
                id="statusDescription_{statusId || 'new'}"
                bind:value={statusDescription}
                oninput={(e) => onStatusChange()}
                placeholder="Description"
                style="min-height: 100px;">
            </textarea>
            <label for="statusDescription_{statusId || 'new'}">Description</label>
        </div>
    </div>
</div>

