<svelte:options customElement="{{
  tag: "bwc-edit-character-status",
  shadow: "none"
}}" />

<script>
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { untrack } from "svelte";
import EditCharacterStatusBasicForm from './EditCharacterStatusBasicForm.svelte';
import EditStatusConsequencesForm from './EditStatusConsequencesForm.svelte';
import EditStatusPossibilitiesForm from './EditStatusPossibilitiesForm.svelte';
import StatusCard from './StatusCard.svelte';
import { isUnsavedStatusId } from './form-utils.js';

let {
  status = null,
  textGroups = [],
  words = [],
  openEntity = (type, entity) => {}, // opens another entity in place of the character
  labelError = "", // what is wrong with the label, if anything
  isCurrent = false, // whether it is the one selected in the form
  onUpdate = () => {},
  onDelete = () => {}
} = $props();

let statusLabel = $state("");
let statusBrief = $state("");
let statusPresence = $state("");
let statusReference = $state("");
let statusDescription = $state("");
let statusId = $state(null);
let transitionId = $state("");
let finaleId = $state("");
// An unsaved status was just added by the user: start with its basic information open and the label focused.
// The sections of the others start closed
let openBasicInfo = $state(untrack(() => isUnsavedStatusId(status?.id)));

// Always reset from prop (same pattern as EditTextForm)
// The parent (EditCharacterForm) maintains localCharacterStatuses and updates it when user edits
// So when the prop updates, it already has the user's edits
$effect(() => {
  if (status) {
    const newStatusId = status.id ?? null;
    statusLabel = status.label || "";
    statusBrief = status.brief || "";
    statusPresence = status.presence || "";
    statusReference = status.reference || "";
    statusDescription = status.description || "";
    statusId = newStatusId;
    transitionId = status.TransitionId ? String(status.TransitionId) : "";
    finaleId = status.FinaleId ? String(status.FinaleId) : "";
  } else {
    statusId = null;
  }
});

const handleStatusChange = () => {
  onUpdate({
    id: statusId ?? null,
    label: statusLabel,
    brief: statusBrief,
    presence: statusPresence,
    reference: statusReference,
    description: statusDescription,
    TransitionId: transitionId ? Number(transitionId) : null,
    FinaleId: finaleId ? Number(finaleId) : null,
    CharacterId: status?.CharacterId ?? null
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
                <div class="accordion accordion-flush" id="character-status-{statusId}-accordion">
                    <div class="accordion-item">
                        <h4 class="accordion-header">
                            <button class="accordion-button {openBasicInfo ? '' : 'collapsed'} p-2" type="button" data-bs-toggle="collapse"
                                    data-bs-target="#flush-collapse-character-status-{statusId}-basic" aria-expanded={openBasicInfo}
                                    aria-controls="flush-collapse-character-status-{statusId}-basic">
                                Basic status information
                            </button>
                        </h4>
                        <div id="flush-collapse-character-status-{statusId}-basic" class="accordion-collapse collapse {openBasicInfo ? 'show' : ''}"
                             data-bs-parent="#character-status-{statusId}-accordion">
                            <div class="accordion-body p-2">
                                <ReadOnlyWhileLive>
                                <EditCharacterStatusBasicForm
                                    focusLabel={openBasicInfo}
                                    {labelError}
                                    bind:statusLabel
                                    bind:statusBrief
                                    bind:statusPresence
                                    bind:statusReference
                                    bind:statusDescription
                                    bind:transitionId
                                    bind:finaleId
                                    {statusId}
                                    {textGroups}
                                    onStatusChange={handleStatusChange}
                                />
                                </ReadOnlyWhileLive>
                            </div>
                        </div>
                    </div>
                    <div class="accordion-item">
                        <h4 class="accordion-header">
                            <button class="accordion-button collapsed p-2" type="button" data-bs-toggle="collapse"
                                    data-bs-target="#flush-collapse-character-status-{statusId}-actions" aria-expanded="false"
                                    aria-controls="flush-collapse-character-status-{statusId}-actions">
                                Actions
                            </button>
                        </h4>
                        <div id="flush-collapse-character-status-{statusId}-actions" class="accordion-collapse collapse"
                             data-bs-parent="#character-status-{statusId}-accordion">
                            <div class="accordion-body p-2">
                                <EditStatusConsequencesForm
                                    entityType="character"
                                    {status}
                                    {statusId}
                                    {words}
                                    {openEntity}
                                />
                            </div>
                        </div>
                    </div>
                    <div class="accordion-item">
                        <h4 class="accordion-header">
                            <button class="accordion-button collapsed p-2" type="button" data-bs-toggle="collapse"
                                    data-bs-target="#flush-collapse-character-status-{statusId}-possibilities" aria-expanded="false"
                                    aria-controls="flush-collapse-character-status-{statusId}-possibilities">
                                Possibilities
                            </button>
                        </h4>
                        <div id="flush-collapse-character-status-{statusId}-possibilities" class="accordion-collapse collapse"
                             data-bs-parent="#character-status-{statusId}-accordion">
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

