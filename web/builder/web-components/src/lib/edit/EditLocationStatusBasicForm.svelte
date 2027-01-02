<script>
import { onMount } from "svelte";
import { isUnsavedStatusId } from './form-utils.js';
import { getDarkDescription, isStatusDark } from '../../../../../../aftertaste/brew/engine/adb/light.js';
import InheritedSelect from './InheritedSelect.svelte';
import TextGroupSelect from './TextGroupSelect.svelte';

let {
  statusLabel = $bindable(""),
  statusDescription = $bindable(""),
  status = null, // with its unsaved changes
  initialStatus = null, // from which this one inherits, or null if this is the initial one
  statusId = null,
  labelError = "", // what is wrong with the label, if anything
  focusLabel = false, // whether to focus the label when the form appears
  transitionId = $bindable(""),
  finaleId = $bindable(""),
  textGroups = [],
  onStatusChange = () => {}
} = $props();

let labelInput;

const isDark = $derived(isStatusDark(status, initialStatus));

onMount(() => {
  if (focusLabel) labelInput.focus();
});
</script>

<div class="row">
    <div class="col-4 mb-2">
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
    <div class="col-4 mb-2">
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
    <div class="col-4 mb-2">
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
    <div class="col-4 mt-2">
        <InheritedSelect
            id="statusDark_{statusId || 'new'}"
            label="Light"
            texts={{ false: "Lit", true: "Dark" }}
            value={status?.dark ?? null}
            inherited={initialStatus ? isStatusDark(initialStatus) : null}
            onChange={(value) => onStatusChange({ dark: value })} />
    </div>
    {#if isDark}
    <div class="col-8 mt-2">
        <div class="form-floating">
            <textarea
                class="form-control"
                id="statusDarkDescription_{statusId || 'new'}"
                value={status?.darkDescription ?? ""}
                oninput={({ currentTarget }) => onStatusChange({ darkDescription: currentTarget.value })}
                placeholder={getDarkDescription(initialStatus) ?? "If empty: “It is pitch dark. You can't see anything.”"}
                title="What the player reads without a light. If empty, the one of the initial status is used, or else “It is pitch dark. You can't see anything.”"
                style="min-height: 80px;"></textarea>
            <label for="statusDarkDescription_{statusId || 'new'}">Description in the dark</label>
        </div>
    </div>
    {/if}
</div>

