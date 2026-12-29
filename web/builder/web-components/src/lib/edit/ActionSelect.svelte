<script>
import { getContext } from "svelte";
import { PENDING_CHANGES } from "./pending-changes.svelte.js";
import SelectWithNew from "./SelectWithNew.svelte";

// The list of an action, which can also create its word. The verbs of movement are not here, because the game understands
// only the synonyms of the built-in ones
const KINDS = [
  { kind: "_0_action", label: "New verb, no complement…" },
  { kind: "_1_action", label: "New verb, 1 complement…" },
  { kind: "_2_action", label: "New verb, 2 complements…" }
];

let {
  id,
  value = "",
  types = KINDS.map(({ kind }) => kind), // of the words which can be created or chosen
  emptyLabel = "",
  error = "", // what is wrong with the choice, if anything
  onSelect = (value) => {},
  children // the options of the saved words
} = $props();

// Provided by the entity form, which creates the new words when it is saved
const pendingChanges = getContext(PENDING_CHANGES);
</script>

<div class="form-floating mb-2">
  <SelectWithNew
    {id}
    label="Action"
    noun="word"
    {value}
    kinds={KINDS.filter(({ kind }) => types.includes(kind))}
    newEntities={pendingChanges.newWords.filter(({ type }) => types.includes(type))}
    onCreate={pendingChanges.createWord}
    onRename={pendingChanges.renameWord}
    error={error || pendingChanges.getWordError(Number(value))}
    {onSelect}
    {children}>
    {#snippet before()}
      <option value="">{emptyLabel}</option>
    {/snippet}
  </SelectWithNew>
</div>
