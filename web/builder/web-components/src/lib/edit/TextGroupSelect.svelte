<script>
import { getContext } from "svelte";
import { PENDING_CHANGES } from "./pending-changes.svelte.js";
import SelectWithNew from "./SelectWithNew.svelte";

// The list of a transition or of a finale, which can also create a text group
let {
  id,
  label,
  value = "",
  textGroups = [],
  onSelect = (value) => {}
} = $props();

// Provided by the entity form, which creates the new text groups when it is saved
const pendingChanges = getContext(PENDING_CHANGES);
</script>

<div class="form-floating">
  <SelectWithNew
    {id}
    {label}
    noun="text group"
    {value}
    newEntities={pendingChanges.newTextGroups}
    onCreate={pendingChanges.createTextGroup}
    onRename={pendingChanges.renameTextGroup}
    {onSelect}>
    {#snippet before()}
      <option value="">None</option>
    {/snippet}
    {#each textGroups as textGroup (textGroup.id)}
      <option value={String(textGroup.id)}>{textGroup.name}</option>
    {/each}
  </SelectWithNew>
</div>
