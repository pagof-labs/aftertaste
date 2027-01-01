<script>
import { AUTOMATIC_WITH_WORDS, getWordsError, normalizeWords } from "../../../../../../aftertaste/brew/engine/utils/variable-words.js";
import { getAutomaticVariables } from "../../../../core/automatic-variables.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { saveChanges } from "../../../../core/entities/entity-utils.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import ReadOnlyWhileLive from "../ReadOnlyWhileLive.svelte";
import { hideEditModal } from "../utils.js";
import EditFormHeader from "./EditFormHeader.svelte";
import { setupModalReset } from "./form-utils.js";
import VariableUsers from "./VariableUsers.svelte";
import VariableWordsFields from "./VariableWordsFields.svelte";

// What the game computes: only the words for the values can be changed
let {
  name,
  openEntity = (type, entity) => {}
} = $props();

const DESCRIPTIONS = {
  location: "The name of the place where the main character is.",
  turns: "The number of actions which succeeded. Commands such as look and inventory do not count, and wait does.",
  chance: "A random number from 1 to 60, new for each command."
};

const value = $derived(getAutomaticVariables().find((variable) => variable.name === name)?.value);
const canHaveWords = $derived(AUTOMATIC_WITH_WORDS.includes(name));
// as text, because the story is replaced also when something else changes, and this must not lose the edits
const savedWords = $derived(JSON.stringify(dataMap.get("story")?.automaticWords?.[name] ?? []));

let words = $state.raw([]);

// Discard the unsaved changes when the modal closes: the same variable can be opened again
let resetCount = $state(0);
$effect(() => setupModalReset(() => resetCount++));

$effect(() => {
  resetCount;
  name;
  words = JSON.parse(savedWords);
});

const isDirty = $derived(JSON.stringify(words) !== savedWords);

const handleSave = async (close) => {
  const isSaved = await saveChanges([{ action: "set-automatic-words", name, words: normalizeWords(words) }]);
  if (isSaved && close) hideEditModal();
};
</script>

<div class="container-fluid bwc-edit-form">
  <div class="row pt-2">
    {#if canHaveWords}
      <EditFormHeader type="automatic-variable" {isDirty} isValid={!getWordsError(words)} onSave={handleSave} />
    {/if}
    <ReadOnlyWhileLive>
      <div class="col-12">
        <p class="mb-2">{DESCRIPTIONS[name]}</p>
        {#if liveMode.isOn}
          <p class="mb-2">Value in the game: <strong>{value}</strong></p>
        {/if}
        <div class="small text-muted">
          The game computes this variable, and no consequence can change it. Write <code>{`{${name}}`}</code> in a text of the
          story to show the value there{#if words.length > 0}, and <code>{`{${name}:word}`}</code> to show its words{/if}.
        </div>
        {#if canHaveWords}
          <VariableWordsFields {words} onChange={(changed) => (words = changed)} />
        {/if}
      </div>
    </ReadOnlyWhileLive>
    <!-- the type of a condition on an automatic variable is its name -->
    <VariableUsers
      {name}
      isUser={({ conditions }) => (conditions ?? []).some(({ type }) => type === name)}
      {openEntity} />
  </div>
</div>
