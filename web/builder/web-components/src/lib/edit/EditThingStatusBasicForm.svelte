<script>
import { onMount } from "svelte";
import { isUnsavedStatusId } from './form-utils.js';
import InheritedSelect from './InheritedSelect.svelte';

let {
  statusLabel = $bindable(""),
  statusDescription = $bindable(""),
  statusContents = $bindable(null),
  hasContents = false, // whether to ask what the player can do with the contents. Those of a surface can always be reached
  inheritedContents = null, // from the initial status, or null if this is the initial one
  light = null, // whether it gives light, or null if it is inherited
  inheritedLight = null, // from the initial status, or null if this is the initial one
  statusId = null,
  labelError = "", // what is wrong with the label, if anything
  focusLabel = false, // whether to focus the label when the form appears
  onStatusChange = () => {}
} = $props();

let labelInput;

const CONTENTS = { hidden: "Hidden", visible: "Visible, but not reachable", reachable: "Reachable" };

const setContents = (value) => {
  // without a value they are the inherited ones or, in the initial status, reachable
  statusContents = value === (inheritedContents ? "" : "reachable") ? null : value;
  onStatusChange();
};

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
        {#if hasContents}
        <div class="form-floating mt-2">
            <select
                class="form-select"
                id="statusContents_{statusId || 'new'}"
                value={statusContents ?? (inheritedContents ? "" : "reachable")}
                onchange={(e) => setContents(e.currentTarget.value)}>
                {#if inheritedContents}
                    <option value="">Inherited: {CONTENTS[inheritedContents].toLowerCase()}</option>
                {/if}
                {#each Object.entries(CONTENTS) as [value, text]}
                    <option {value}>{text}</option>
                {/each}
            </select>
            <label for="statusContents_{statusId || 'new'}">Contents</label>
        </div>
        {/if}
        <div class="mt-2">
            <InheritedSelect
                id="statusLight_{statusId || 'new'}"
                label="Gives light"
                texts={{ false: "No", true: "Yes" }}
                value={light}
                inherited={inheritedLight}
                onChange={(value) => onStatusChange({ light: value })} />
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

