<svelte:options customElement="{{
  tag: "bwc-edit-variable-form",
  shadow: "none"
}}" />

<script>
import { consequenceTypes } from "../../../../../../aftertaste/brew/engine/adb/consequence-types.js";
import { usesVariable } from "../../../../../../aftertaste/brew/engine/adb/rule-types.js";
import {
  hasPlaceholder,
  isAutomaticVariable,
  isSameVariable,
  isScoreVariable,
  isVariableName,
} from "../../../../../../aftertaste/brew/engine/utils/variable-names.js";
import { getWordsError, normalizeWords } from "../../../../../../aftertaste/brew/engine/utils/variable-words.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { hideEditModal } from "../utils.js";
import BuilderNotesField from "./BuilderNotesField.svelte";
import EditFormHeader from "./EditFormHeader.svelte";
import EntityLinks from "./EntityLinks.svelte";
import { setupModalReset } from "./form-utils.js";
import VariableWordsFields from "./VariableWordsFields.svelte";

let {
  entity = null,
  variables = [],
  save = async (data) => false,
  openEntity = (type, entity) => {}
} = $props();

const saved = $derived({
  name: entity?.name ?? "",
  value: entity?.value ?? 0,
  words: entity?.words ?? [],
  notes: entity?.builder_notes ?? ""
});

let name = $state("");
let value = $state(0); // null if the field is empty or wrong
let words = $state.raw([]);
let notes = $state("");

// Discard the unsaved changes when the modal closes: the same entity can be opened again
let resetCount = $state(0);
$effect(() => setupModalReset(() => resetCount++));

// It changes only when this variable is saved, or when the game changes it
$effect(() => {
  resetCount;
  ({ name, value, words, notes } = saved);
});

const isDirty = $derived(
  name !== saved.name ||
    value !== saved.value ||
    notes !== saved.notes ||
    JSON.stringify(words) !== JSON.stringify(saved.words)
);
const nameError = $derived.by(() => {
  if (!name.trim()) return "Name is required";
  if (!isVariableName(name.trim())) return "Only letters, digits and _";
  // an older story can have it already
  if (name.trim() !== saved.name && isAutomaticVariable(name.trim())) return "This is an automatic variable: choose another name";
  const isTaken = variables.some((other) => other.id !== entity?.id && isSameVariable(other.name, name.trim()));
  return isTaken ? "A variable with this name already exists" : "";
});
const isValueValid = $derived(Number.isSafeInteger(value));
const areWordsValid = $derived(!getWordsError(words));
const shownName = $derived(nameError ? "name" : name.trim());

// The command which prints the score. An older story gets it when the variable is saved, unless it uses the word for something else
const scoreWords = $derived((dataMap.get("word") ?? []).filter(({ text }) => text === "score"));
const isScoreTaken = $derived(scoreWords.length > 0 && !scoreWords.some(({ type }) => type === "command"));

// while the builder shows a game, the value is the one of the game
const initialValue = $derived(
  liveMode.isOn ? liveMode.getWritten("variable")?.find(({ id }) => id === entity?.id)?.value : undefined
);

// The entities whose consequences change this variable, or have a condition on it
const OWNERS = { location: "LocationId", thing: "ThingId", character: "CharacterId" };
const users = $derived(
  Object.entries(OWNERS)
    .map(([type, ownerId]) => {
      const statusIds = new Set(
        consequenceTypes
          .filter(({ owner }) => owner === type)
          .flatMap((consequence) =>
            (dataMap.get(consequence.type) ?? [])
              .filter((row) => usesVariable(row, entity?.id))
              .map((row) => row[consequence.ownerColumn])
          )
      );
      const ids = new Set((dataMap.get(`${type}-status`) ?? []).filter(({ id }) => statusIds.has(id)).map((s) => s[ownerId]));
      return { type, entities: (dataMap.get(type) ?? []).filter(({ id }) => ids.has(id)) };
    })
    .filter(({ entities }) => entities.length > 0)
);

const isInStatusLine = $derived(
  entity?.id != null &&
    Object.values(dataMap.get("story")?.statusLine ?? {}).some((text) => hasPlaceholder(text, entity.name))
);

const handleSave = async (close) => {
  const isSaved = await save({
    id: entity?.id ?? null,
    name: name.trim(),
    value,
    words: normalizeWords(words),
    builder_notes: notes || null
  });
  if (isSaved && close) hideEditModal();
};
</script>

<div class="container-fluid bwc-edit-form">
  <div class="row pt-2">
    <EditFormHeader {entity} type="variable" {isDirty} isValid={!nameError && isValueValid && areWordsValid} onSave={handleSave} />
    <ReadOnlyWhileLive>
      <div class="col-12">
        <div class="form-floating mb-2">
          <input
            type="text"
            class={["form-control", { "is-invalid": isDirty && nameError }]}
            id="variableName"
            bind:value={name}
            autocomplete="off"
            placeholder="Name"
            required>
          <label for="variableName">Unique name <span class="text-danger">*</span></label>
          {#if isDirty && nameError}
            <div class="invalid-feedback">{nameError}</div>
          {/if}
        </div>
        <div class="form-floating mb-2">
          <input
            type="number"
            step="1"
            class={["form-control", { "is-invalid": !isValueValid }]}
            id="variableValue"
            bind:value
            placeholder="Value">
          <label for="variableValue">{liveMode.isOn ? "Value in the game" : "Initial value"}</label>
          {#if !isValueValid}
            <div class="invalid-feedback">A whole number is required</div>
          {/if}
        </div>
        {#if initialValue !== undefined}
          <div class="small text-muted mb-2">Initial value: {initialValue}</div>
        {/if}
        <div class="small text-muted">
          Write <code>{`{${shownName}}`}</code> in a text of the story to show the value there{#if words.length > 0}, and
          <code>{`{${shownName}:word}`}</code> to show its words{/if}.
        </div>
        <VariableWordsFields {words} onChange={(changed) => (words = changed)} />
        {#if isScoreVariable(name.trim())}
          {#if isScoreTaken}
            <div class="small text-warning mt-2">
              This story uses the word "score" for something else, so the player cannot type it to know the score.
            </div>
          {:else}
            <div class="small text-muted mt-2">
              The command <code>score</code> of the player shows the values of <code>score</code> and <code>max_score</code>.
              {#if scoreWords.length === 0}This story does not have it yet: it is added when you save this variable.{/if}
            </div>
          {/if}
        {/if}
      </div>
      <BuilderNotesField id="variableNotes" bind:value={notes} />
    </ReadOnlyWhileLive>
    {#if entity?.id}
      {#each users as { type, entities } (type)}
        <EntityLinks title="Used by the {type}s" {type} {entities} {openEntity} />
      {:else}
        <div class="small text-muted mt-2">No consequence uses this variable</div>
      {/each}
      {#if isInStatusLine}
        <div class="small text-muted mt-2">Used by the status line of the story</div>
      {/if}
    {/if}
  </div>
</div>
