<script>
import { onMount } from "svelte";
import { isUnsavedStatusId } from './form-utils.js';
import InheritedSelect from './InheritedSelect.svelte';
import TextGroupSelect from './TextGroupSelect.svelte';

let {
  statusLabel = $bindable(""),
  statusBrief = $bindable(""),
  statusPresence = $bindable(""),
  statusReference = $bindable(""),
  statusDescription = $bindable(""),
  light = null, // whether it gives light, or null if it is inherited
  inheritedLight = null, // from the initial status, or null if this is the initial one
  statusId = null,
  labelError = "", // what is wrong with the label, if anything
  focusLabel = false, // whether to focus the label when the form appears
  transitionId = $bindable(""),
  finaleId = $bindable(""),
  textGroups = [],
  onStatusChange = () => {}
} = $props();

let labelInput;

onMount(() => {
  if (focusLabel) labelInput.focus();
});
</script>

<div class="row">
    <div class="col-4 mb-2 pe-1">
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
    <div class="col-4 mb-2 px-1">
        <TextGroupSelect
            id="statusTransition_{statusId || 'new'}"
            label="Transition"
            value={transitionId}
            {textGroups}
            onSelect={(id) => {
                transitionId = id;
                onStatusChange();
            }}
        />
    </div>
    <div class="col-4 mb-2 ps-1">
        <TextGroupSelect
            id="statusFinale_{statusId || 'new'}"
            label="Finale"
            value={finaleId}
            {textGroups}
            onSelect={(id) => {
                finaleId = id;
                onStatusChange();
            }}
        />
    </div>
    <div class="col-6 mb-2 pe-1">
        <div class="form-floating">
            <input 
                type="text" 
                class="form-control" 
                id="statusPresence_{statusId || 'new'}"
                bind:value={statusPresence}
                oninput={(e) => onStatusChange()}
                placeholder="For example &quot;A guard&quot;, shown as &quot;A guard is here.&quot;"
                title="For example &quot;A guard&quot;, shown as &quot;A guard is here&quot;. If empty, the one of the initial status is used, or else the name">
            <label for="statusPresence_{statusId || 'new'}">Name in location descriptions</label>
        </div>
    </div>
    <div class="col-6 mb-2 ps-1">
        <div class="form-floating">
            <input 
                type="text" 
                class="form-control" 
                id="statusReference_{statusId || 'new'}"
                bind:value={statusReference}
                oninput={(e) => onStatusChange()}
                placeholder="For example &quot;the guard&quot;, shown as &quot;You examine the guard.&quot;"
                title="For example &quot;the guard&quot;, shown as &quot;You examine the guard&quot;. If empty, the one of the initial status is used, or else the name">
            <label for="statusReference_{statusId || 'new'}">Name in replies</label>
        </div>
    </div>
    <div class="col-4 mb-2 pe-1">
        <InheritedSelect
            id="statusLight_{statusId || 'new'}"
            label="Gives light"
            texts={{ false: "No", true: "Yes" }}
            value={light}
            inherited={inheritedLight}
            onChange={(value) => onStatusChange({ light: value })} />
    </div>
    <div class="col-8 mb-2 ps-1">
        <div class="form-floating">
            <input 
                type="text" 
                class="form-control" 
                id="statusBrief_{statusId || 'new'}"
                bind:value={statusBrief}
                oninput={(e) => onStatusChange()}
                placeholder="Brief">
            <label for="statusBrief_{statusId || 'new'}">Brief</label>
        </div>
    </div>
    <div class="col-12 mb-0">
        <div class="form-floating">
            <textarea 
                class="form-control" 
                id="statusDescription_{statusId || 'new'}"
                bind:value={statusDescription}
                oninput={(e) => onStatusChange()}
                placeholder="Description"
                style="min-height: 120px;">
            </textarea>
            <label for="statusDescription_{statusId || 'new'}">Description</label>
        </div>
    </div>
</div>

