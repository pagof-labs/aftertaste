<svelte:options customElement="{{
  tag: "bwc-edit-thing-status",
  shadow: "none"
}}" />

<script>
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { untrack } from "svelte";
import EditThingStatusBasicForm from './EditThingStatusBasicForm.svelte';
import EditStatusConsequencesForm from './EditStatusConsequencesForm.svelte';
import EditStatusPossibilitiesForm from './EditStatusPossibilitiesForm.svelte';
import StatusCard from './StatusCard.svelte';
import { isUnsavedStatusId } from './form-utils.js';

let {
  status = null,
  container = "", // of the thing, also if it is not saved yet: see containers.js
  initialStatus = null, // of the same thing
  words = [],
  openEntity = (type, entity) => {}, // opens another entity in place of the thing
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
// The sections of the others start closed
let openBasicInfo = $state(untrack(() => isUnsavedStatusId(status?.id)));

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
</script>

<StatusCard
    statusId={status?.id ?? null}
    label={statusLabel}
    {labelError}
    {isCurrent}
    onClose={() => (openBasicInfo = false)}
    {onDelete}>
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
                                <EditStatusConsequencesForm
                                    entityType="thing"
                                    {status}
                                    {statusId}
                                    {words}
                                    {openEntity}
                                />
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
</StatusCard>

