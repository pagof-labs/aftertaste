<script>
import { tick } from "svelte";

// A list which can also create what is chosen: "New location…" replaces the list with a field for the name.
// The new entities have temporary ids, and are created when the form is saved
const NEW = "new"; // followed by the kind
const RENAME = "rename";

let {
  id,
  label,
  noun, // what is created, e.g. "location"
  value = "", // the selected option
  currentId = value, // the id of the chosen entity, if the selected option does not say it
  kinds = [{ kind: "", label: `New ${noun}…` }], // what can be created: a choice of the list for each one
  newEntities = [], // not saved yet: { id, name }
  onSelect = (value) => {},
  onCreate = (name, kind) => 0, // returns the temporary id
  onRename = (id, name) => {},
  onConfirmName = () => {}, // when the user presses Enter in the name
  error = "", // what is wrong with the choice or with the name, if anything
  selectClass = "",
  before, // the options before "New…"
  children, // the options of the saved entities
  "aria-label": ariaLabel,
} = $props();

const newEntity = $derived(newEntities.find((entity) => String(entity.id) === currentId));

// While the user types the name of a new entity: { id, name, kind, previousId, previousName }.
// The id is null until there is a name, and previousName is empty if the entity is not being renamed
let naming = $state.raw(null);
let select = $state(null);

const handleChange = (e) => {
  const chosen = e.target.value || "";
  if (chosen.startsWith(NEW)) {
    naming = { id: null, name: "", kind: chosen.slice(NEW.length), previousId: value, previousName: "" };
  } else if (chosen === RENAME) {
    naming = { id: newEntity.id, name: newEntity.name, previousId: currentId, previousName: newEntity.name };
  } else {
    onSelect(chosen);
  }
};

const undoNaming = () => {
  if (naming.previousName) onRename(naming.id, naming.previousName);
  onSelect(naming.previousId);
};

// The name is used at each key, so that the form can be saved while the field still has the focus
const handleNameInput = (e) => {
  naming = { ...naming, name: e.target.value };
  const name = naming.name.trim();
  if (!name) {
    undoNaming();
    return;
  }
  if (naming.id === null) naming = { ...naming, id: onCreate(name, naming.kind) };
  else onRename(naming.id, name);
  onSelect(String(naming.id));
};

const handleNameKeydown = async (e) => {
  if (e.isComposing || (e.key !== "Enter" && e.key !== "Escape")) return;
  e.preventDefault();
  // Escape would also close the form
  e.stopPropagation();
  if (e.key === "Escape") undoNaming();
  naming = null;
  await tick();
  select?.focus();
  if (e.key === "Enter") onConfirmName();
};

const focusName = (input) => {
  input.focus();
  input.select();
};
</script>

{#if naming}
  <input
    type="text"
    class={["form-control", { "is-invalid": error }]}
    {id}
    value={naming.name}
    oninput={handleNameInput}
    onkeydown={handleNameKeydown}
    onblur={() => (naming = null)}
    {@attach focusName}
    autocomplete="off"
    placeholder="New {noun}">
  <label for={id}>New {noun}</label>
{:else}
  <select aria-label={ariaLabel} class={["form-select", { "is-invalid": error }, selectClass]} bind:this={select} {id} {value} onchange={handleChange}>
    {@render before?.()}
    {#each kinds as { kind, label } (kind)}
      <option value={NEW + kind}>{label}</option>
    {/each}
    {#if newEntity}
      <option value={RENAME}>Rename "{newEntity.name}"…</option>
    {/if}
    {#each newEntities as entity (entity.id)}
      <option value={String(entity.id)}>{entity.name}</option>
    {/each}
    {@render children?.()}
  </select>
  <label for={id}>{label}</label>
{/if}
{#if error}
  <div class="invalid-feedback">{error}</div>
{/if}
