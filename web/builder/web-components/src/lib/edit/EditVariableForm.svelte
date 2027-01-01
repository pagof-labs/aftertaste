<svelte:options customElement="{{
  tag: "bwc-edit-variable-form",
  shadow: "none"
}}" />

<script>
import { usesVariable } from "../../../../../../aftertaste/brew/engine/adb/rule-types.js";
import {
  findUnknownPlaceholders,
  isAutomaticVariable,
  isSameVariable,
  isScoreVariable,
  isVariableName,
} from "../../../../../../aftertaste/brew/engine/utils/variable-names.js";
import { isSameName } from "../../../../../../aftertaste/brew/engine/utils/entity-names.js";
import { getWordsError, normalizeWords } from "../../../../../../aftertaste/brew/engine/utils/variable-words.js";
import { getAutomaticVariables } from "../../../../core/automatic-variables.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { hideEditModal } from "../utils.js";
import BuilderNotesField from "./BuilderNotesField.svelte";
import EditFormHeader from "./EditFormHeader.svelte";
import FormSection from "./FormSection.svelte";
import FormSections from "./FormSections.svelte";
import { setupModalReset } from "./form-utils.js";
import VariableItemFields from "./VariableItemFields.svelte";
import VariableUsers from "./VariableUsers.svelte";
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
  inventoryText: entity?.inventoryText ?? "",
  hiddenIfZero: entity?.hiddenIfZero ?? false,
  increaseText: entity?.increaseText ?? "",
  decreaseText: entity?.decreaseText ?? "",
  item: {
    isItem: Boolean(entity?.itemName),
    itemName: entity?.itemName ?? "",
    itemSingular: entity?.itemSingular ?? "",
    oneText: entity?.oneText ?? "",
    amounts: Object.entries(entity?.amounts ?? {}).map(([id, amount]) => ({ locationId: Number(id), amount }))
  },
  notes: entity?.builder_notes ?? ""
});

let name = $state("");
let value = $state(0); // null if the field is empty or wrong
let words = $state.raw([]);
let inventoryText = $state("");
let hiddenIfZero = $state(false);
let increaseText = $state("");
let decreaseText = $state("");
// what the player can take: see VariableItemFields
let item = $state.raw({ isItem: false, itemName: "", itemSingular: "", oneText: "", amounts: [] });
let notes = $state("");

// Discard the unsaved changes when the modal closes: the same entity can be opened again
let resetCount = $state(0);
$effect(() => setupModalReset(() => resetCount++));

// It changes only when this variable is saved, or when the game changes it
$effect(() => {
  resetCount;
  ({ name, value, words, inventoryText, hiddenIfZero, increaseText, decreaseText, item, notes } = saved);
});

// Every story has the variables of the score, with these names
const isPredefined = $derived(Boolean(entity?.id) && isScoreVariable(saved.name));

const isDirty = $derived(
  name !== saved.name ||
    value !== saved.value ||
    notes !== saved.notes ||
    inventoryText !== saved.inventoryText ||
    hiddenIfZero !== saved.hiddenIfZero ||
    increaseText !== saved.increaseText ||
    decreaseText !== saved.decreaseText ||
    JSON.stringify(item) !== JSON.stringify(saved.item) ||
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
const wordsError = $derived(getWordsError(words));
const itemNameError = $derived.by(() => {
  if (!item.isItem) return "";
  if (!item.itemName.trim()) return "The name is required";
  const isTaken = variables.some((other) => other.id !== entity?.id && other.itemName && isSameName(other.itemName, item.itemName));
  return isTaken ? "Another variable has this name" : "";
});
const isInventoryTextMissing = $derived(item.isItem && !inventoryText.trim());
const itemError = $derived.by(() => {
  if (itemNameError) return itemNameError;
  if (isInventoryTextMissing) return "The text is required";
  const isComplete = ({ locationId, amount }) => locationId !== null && Number.isSafeInteger(amount);
  return item.isItem && !item.amounts.every(isComplete) ? "An amount is not complete" : "";
});
const shownName = $derived(nameError ? "name" : name.trim());

// Saving changes the old name in the text, so both are right
const findUnknownNames = (...texts) =>
  findUnknownPlaceholders(texts.join(" "), [
    ...variables,
    ...getAutomaticVariables(),
    ...[saved.name, name.trim()].filter(Boolean).map((name) => ({ name }))
  ]);

// The command which prints the score. An older story gets it when the variable, or a consequence which changes it, is saved,
// unless it uses the word for something else
const scoreWords = $derived((dataMap.get("word") ?? []).filter(({ text }) => text === "score"));
const isScoreTaken = $derived(scoreWords.length > 0 && !scoreWords.some(({ type }) => type === "command"));

// while the builder shows a game, the value is the one of the game
const initialValue = $derived(
  liveMode.isOn ? liveMode.getWritten("variable")?.find(({ id }) => id === entity?.id)?.value : undefined
);

const handleSave = async (close) => {
  const isSaved = await save({
    id: entity?.id ?? null,
    name: name.trim(),
    value,
    words: normalizeWords(words),
    inventoryText: inventoryText.trim() || null,
    hiddenIfZero: Boolean(inventoryText.trim()) && hiddenIfZero,
    increaseText: increaseText.trim() || null,
    decreaseText: decreaseText.trim() || null,
    itemName: item.isItem ? item.itemName.trim() : null,
    itemSingular: (item.isItem && item.itemSingular.trim()) || null,
    oneText: (item.isItem && item.oneText.trim()) || null,
    amounts: item.isItem ? Object.fromEntries(item.amounts.map(({ locationId, amount }) => [locationId, amount])) : null,
    builder_notes: notes || null
  });
  if (isSaved && close) hideEditModal();
};
</script>

{#snippet unknownNamesWarning(names)}
  {#if names.length > 0}
    <div class="small text-warning mb-2">
      No variable has this name: {names.map((name) => `{${name}}`).join(", ")}
    </div>
  {/if}
{/snippet}

<div class="container-fluid bwc-edit-form">
  <div class="row pt-2">
    <EditFormHeader {entity} type="variable" {isDirty} isDeletable={!isPredefined} isValid={!nameError && isValueValid && !wordsError && !itemError} onSave={handleSave} />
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
            disabled={isPredefined}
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
        {#if isPredefined}
          <div class="small text-muted mt-2">Every story has this variable: it cannot be renamed or deleted.</div>
          {#if isScoreTaken}
            <div class="small text-warning mt-2">
              This story uses the word "score" for something else, so the player cannot type it to know the score.
            </div>
          {:else}
            <div class="small text-muted mt-2">
              The command <code>score</code> of the player shows the values of <code>score</code> and <code>max_score</code>, which
              is not shown if it is 0.
              {#if scoreWords.length === 0}This story does not have it yet: it is added when you save this variable, or a consequence which changes it.{/if}
            </div>
          {/if}
        {/if}
      </div>
    </ReadOnlyWhileLive>
    <div class="col-12 mt-3 px-0">
      <!-- closed again when the modal closes, as the same variable can be opened again -->
      {#key resetCount}
      <FormSections>
        <FormSection title="Words for the values" error={wordsError}>
          <ReadOnlyWhileLive>
            <VariableWordsFields {words} hasTitle={false} onChange={(changed) => (words = changed)} />
          </ReadOnlyWhileLive>
        </FormSection>
        <FormSection title="Inventory" error={itemError}>
          <ReadOnlyWhileLive>
            <div class="form-floating mb-2">
              <input
                type="text"
                class={["form-control", { "is-invalid": isInventoryTextMissing }]}
                id="variableInventoryText"
                bind:value={inventoryText}
                autocomplete="off"
                placeholder="Text in the inventory">
              <label for="variableInventoryText">Text in the inventory</label>
              {#if isInventoryTextMissing}
                <div class="invalid-feedback">The text is required, because the player can take it</div>
              {/if}
            </div>
            {@render unknownNamesWarning(findUnknownNames(inventoryText, item.isItem ? item.oneText : ""))}
            {#if inventoryText.trim()}
              <div class="form-check mb-2">
                <input class="form-check-input" type="checkbox" id="variableHiddenIfZero" bind:checked={hiddenIfZero}>
                <label class="form-check-label" for="variableHiddenIfZero">Hide when the value is 0</label>
              </div>
            {/if}
            <div class="small text-muted">
              The command <code>inventory</code> lists it after the things, for example <code>{`{${shownName}} gold coins`}</code>.
              {#if !item.isItem}It is only a text: the player cannot drop it, give it or examine it.{/if}
            </div>
            <VariableItemFields {...item} {isPredefined} nameError={isDirty ? itemNameError : ""} onChange={(data) => (item = { ...item, ...data })} />
          </ReadOnlyWhileLive>
        </FormSection>
        <FormSection title="Texts when it changes">
          <ReadOnlyWhileLive>
            <div class="form-floating mb-2">
              <input
                type="text"
                class="form-control"
                id="variableIncreaseText"
                bind:value={increaseText}
                autocomplete="off"
                placeholder="Text when it increases">
              <label for="variableIncreaseText">Text when it increases</label>
            </div>
            <div class="form-floating mb-2">
              <input
                type="text"
                class="form-control"
                id="variableDecreaseText"
                bind:value={decreaseText}
                autocomplete="off"
                placeholder="Text when it decreases">
              <label for="variableDecreaseText">Text when it decreases</label>
            </div>
            {@render unknownNamesWarning(findUnknownNames(increaseText, decreaseText))}
            <div class="small text-muted">
              The game prints it after a command whose consequences change the value, for example
              <code>{`You gain {${shownName}:change} gold coins.`}</code>
            </div>
          </ReadOnlyWhileLive>
        </FormSection>
      </FormSections>
      {/key}
    </div>
    <ReadOnlyWhileLive>
      <BuilderNotesField id="variableNotes" bind:value={notes} />
    </ReadOnlyWhileLive>
    {#if entity?.id}
      <VariableUsers name={entity.name} isUser={(row) => usesVariable(row, entity.id)} {openEntity} />
    {/if}
  </div>
</div>
