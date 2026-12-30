<svelte:options customElement="{{
  tag: "bwc-edit-thing-status",
  shadow: "none"
}}" />

<script>
import { liveMode } from "../../../../core/live-mode.svelte.js";
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { untrack } from "svelte";
import EditThingStatusBasicForm from './EditThingStatusBasicForm.svelte';
import EditStatusConsequencesForm from './EditStatusConsequencesForm.svelte';
import EditStatusPossibilitiesForm from './EditStatusPossibilitiesForm.svelte';
import { isUnsavedStatusId } from './form-utils.js';

let {
  status = null,
  container = "", // of the thing, also if it is not saved yet: see containers.js
  initialStatus = null, // of the same thing
  words = [],
  labelError = "", // what is wrong with the label, if anything
  isCurrent = false, // whether it is the one selected in the form
  onUpdate = () => {},
  onDelete = () => {}
} = $props();

let statusLabel = $state("");
let statusDescription = $state("");
let statusContents = $state(null);
let statusId = $state(null);
// An unsaved status was just added by the user: start with its basic information open and the label focused.
// The others start expanded, with all their sections closed
let openBasicInfo = $state(untrack(() => isUnsavedStatusId(status?.id)));
let isCollapsed = $state(false);

// Always reset from prop (same pattern as EditTextForm)
// The parent (EditThingForm) maintains localThingStatuses and updates it when user edits
// So when the prop updates, it already has the user's edits
$effect(() => {
  if (status) {
    const newStatusId = status.id ?? null;
    statusLabel = status.label || "";
    statusDescription = status.description || "";
    statusContents = status.contents || null;
    statusId = newStatusId;
  } else {
    statusId = null;
  }
});

const handleStatusChange = () => {
  onUpdate({
    id: statusId ?? null,
    label: statusLabel,
    description: statusDescription,
    contents: statusContents,
    ThingId: status?.ThingId ?? null
  });
};

const toggleCollapsed = () => {
  isCollapsed = !isCollapsed;
  openBasicInfo = false;
};
</script>

<div class="mb-3 border rounded p-2">
    <input type="hidden" value={statusId} />
    <div class="d-flex justify-content-between align-items-center">
        <button 
            type="button"
            class="me-2 d-flex align-items-center btn btn-link p-0 border-0 text-decoration-none text-light" 
            style="cursor: pointer; background: none; color: inherit;"
            onclick={toggleCollapsed}
            aria-label={isCollapsed ? 'Expand status' : 'Collapse status'}>
            <i class="mx-1 bi {isCollapsed ? 'bi-chevron-right' : 'bi-chevron-down'}"></i>
            <h6 class="mb-0">{statusLabel || '(No label)'}</h6>
            {#if isCurrent}
                <span class="badge text-bg-info ms-2">Current</span>
            {/if}
            {#if labelError && isCollapsed}
                <span class="badge bg-danger ms-2">{labelError}</span>
            {/if}
        </button>
        {#if !liveMode.isOn && (statusLabel != "initial" || isUnsavedStatusId(statusId))}
        <button 
            type="button" 
            class="btn btn-sm btn-outline-danger"
            onclick={() => onDelete()}>
            Delete
        </button>
        {/if}
    </div>
        {#if !isCollapsed}
        <div class="mt-2">
            <div class="flex-grow-1">
                <div class="accordion accordion-flush" id="thing-status-{statusId}-accordion">
                    <div class="accordion-item">
                        <h2 class="accordion-header">
                            <button class="accordion-button {openBasicInfo ? '' : 'collapsed'} p-2" type="button" data-bs-toggle="collapse"
                                    data-bs-target="#flush-collapse-thing-status-{statusId}-basic" aria-expanded={openBasicInfo}
                                    aria-controls="flush-collapse-thing-status-{statusId}-basic">
                                Basic status information
                            </button>
                        </h2>
                        <div id="flush-collapse-thing-status-{statusId}-basic" class="accordion-collapse collapse {openBasicInfo ? 'show' : ''}"
                             data-bs-parent="#thing-status-{statusId}-accordion">
                            <div class="accordion-body p-2">
                                <ReadOnlyWhileLive>
                                <EditThingStatusBasicForm
                                    focusLabel={openBasicInfo}
                                    {labelError}
                                    bind:statusLabel
                                    bind:statusDescription
                                    bind:statusContents
                                    hasContents={container === "in"}
                                    inheritedContents={initialStatus && initialStatus.id !== statusId ? (initialStatus.contents || "reachable") : null}
                                    {statusId}
                                    onStatusChange={handleStatusChange}
                                />
                                </ReadOnlyWhileLive>
                            </div>
                        </div>
                    </div>
                    <div class="accordion-item">
                        <h2 class="accordion-header">
                            <button class="accordion-button collapsed p-2" type="button" data-bs-toggle="collapse"
                                    data-bs-target="#flush-collapse-thing-status-{statusId}-actions" aria-expanded="false"
                                    aria-controls="flush-collapse-thing-status-{statusId}-actions">
                                Actions
                            </button>
                        </h2>
                        <div id="flush-collapse-thing-status-{statusId}-actions" class="accordion-collapse collapse"
                             data-bs-parent="#thing-status-{statusId}-accordion">
                            <div class="accordion-body p-2">
                                <ReadOnlyWhileLive>
                                <EditStatusConsequencesForm
                                    entityType="thing"
                                    {status}
                                    {statusId}
                                    {words}
                                />
                                </ReadOnlyWhileLive>
                            </div>
                        </div>
                    </div>
                    <div class="accordion-item">
                        <h2 class="accordion-header">
                            <button class="accordion-button collapsed p-2" type="button" data-bs-toggle="collapse"
                                    data-bs-target="#flush-collapse-thing-status-{statusId}-possibilities" aria-expanded="false"
                                    aria-controls="flush-collapse-thing-status-{statusId}-possibilities">
                                Possibilities
                            </button>
                        </h2>
                        <div id="flush-collapse-thing-status-{statusId}-possibilities" class="accordion-collapse collapse"
                             data-bs-parent="#thing-status-{statusId}-accordion">
                            <div class="accordion-body p-2">
                                <ReadOnlyWhileLive>
                                <EditStatusPossibilitiesForm
                                    {statusId}
                                    {words}
                                />
                                </ReadOnlyWhileLive>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        {/if}
</div>

