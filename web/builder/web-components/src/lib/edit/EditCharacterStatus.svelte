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
import { givesLight } from '../../../../../../aftertaste/brew/engine/adb/light.js';
import FormSection from "./FormSection.svelte";
import FormSections from "./FormSections.svelte";
import StatusCard from './StatusCard.svelte';
import { isUnsavedStatusId } from './form-utils.js';

let {
  status = null,
  initialStatus = null, // of the same character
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

// From which this one inherits, or null if this is the initial one
const inheritedStatus = $derived(initialStatus && initialStatus.id !== status?.id ? initialStatus : null);

const handleStatusChange = (changes = {}) => {
  onUpdate({
    id: statusId ?? null,
    label: statusLabel,
    brief: statusBrief,
    presence: statusPresence,
    reference: statusReference,
    description: statusDescription,
    TransitionId: transitionId ? Number(transitionId) : null,
    FinaleId: finaleId ? Number(finaleId) : null,
    light: status?.light ?? null,
    CharacterId: status?.CharacterId ?? null,
    ...changes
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
    <FormSections>
        <FormSection title="Basic status information" isOpen={openBasicInfo} error={labelError}>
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
                    light={status?.light ?? null}
                    inheritedLight={inheritedStatus ? givesLight(inheritedStatus) : null}
                    {statusId}
                    {textGroups}
                    onStatusChange={handleStatusChange}
                />
            </ReadOnlyWhileLive>
        </FormSection>
        <FormSection title="Consequences">
            <EditStatusConsequencesForm
                entityType="character"
                {status}
                {statusId}
                {words}
                {openEntity}
            />
        </FormSection>
        <FormSection title="Possibilities">
            <ReadOnlyWhileLive>
                <EditStatusPossibilitiesForm
                    {statusId}
                    {words}
                />
            </ReadOnlyWhileLive>
        </FormSection>
    </FormSections>
</StatusCard>

