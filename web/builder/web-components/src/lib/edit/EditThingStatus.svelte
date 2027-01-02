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
import { givesLight } from '../../../../../../aftertaste/brew/engine/adb/light.js';
import FormSection from "./FormSection.svelte";
import FormSections from "./FormSections.svelte";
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

// From which this one inherits, or null if this is the initial one
const inheritedStatus = $derived(initialStatus && initialStatus.id !== status?.id ? initialStatus : null);

const handleStatusChange = (changes = {}) => {
  onUpdate({
    id: statusId ?? null,
    label: statusLabel,
    description: statusDescription,
    contents: statusContents,
    light: status?.light ?? null,
    ThingId: status?.ThingId ?? null,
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
                <EditThingStatusBasicForm
                    focusLabel={openBasicInfo}
                    {labelError}
                    bind:statusLabel
                    bind:statusDescription
                    bind:statusContents
                    hasContents={container === "in"}
                    inheritedContents={initialStatus && initialStatus.id !== statusId ? (initialStatus.contents || "reachable") : null}
                    light={status?.light ?? null}
                    inheritedLight={inheritedStatus ? givesLight(inheritedStatus) : null}
                    {statusId}
                    onStatusChange={handleStatusChange}
                />
            </ReadOnlyWhileLive>
        </FormSection>
        <FormSection title="Consequences">
            <EditStatusConsequencesForm
                entityType="thing"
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

