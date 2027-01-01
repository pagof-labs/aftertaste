<script>
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { isMainCharacter } from "../utils.js";

// What the player can take and drop of a variable, such as coins: see amounts.js in the engine
let {
  isItem = false,
  itemName = "",
  itemSingular = "",
  oneText = "",
  amounts = [], // [{ locationId, amount }], with null for what is missing
  isPredefined = false,
  nameError = "",
  onChange = (data) => {} // receives only the fields which change
} = $props();

const story = $derived(dataMap.get("story"));
const mainInventoryId = $derived(
  (dataMap.get("character") ?? []).find((character) => isMainCharacter("character", character, story))?.InventoryId
);
// also the inventories and the contents of the things, but the main character carries the value
const locations = $derived(
  (dataMap.get("location") ?? [])
    .filter(({ id }) => id !== mainInventoryId)
    .toSorted((a, b) => a.name.localeCompare(b.name))
);
const isFree = (id, index) => !amounts.some(({ locationId }, i) => locationId === id && i !== index);

const updateAmount = (index, data) =>
  onChange({ amounts: amounts.map((row, i) => (i === index ? { ...row, ...data } : row)) });
const toAmount = ({ value }) => (/^\d+$/.test(value.trim()) ? Number(value) : null);

// A story can use the verb for something else
const giveWords = $derived((dataMap.get("word") ?? []).filter(({ text }) => text === "give"));
const isGiveTaken = $derived(
  giveWords.length > 0 && !giveWords.some(({ id, type, CanonicalId }) => type === "_2_action" && CanonicalId === id)
);
</script>

{#snippet textField(field, label, value, error = "")}
  <div class="form-floating mb-2">
    <input
      type="text"
      class={["form-control", { "is-invalid": error }]}
      id="variable-{field}"
      {value}
      oninput={(e) => onChange({ [field]: e.currentTarget.value })}
      autocomplete="off"
      placeholder={label}>
    <label for="variable-{field}">{label}</label>
    {#if error}<div class="invalid-feedback">{error}</div>{/if}
  </div>
{/snippet}

{#if !isPredefined}
  <div class="form-check mt-3 mb-2">
    <input
      class="form-check-input"
      type="checkbox"
      id="variableIsItem"
      checked={isItem}
      onchange={(e) => onChange({ isItem: e.currentTarget.checked })}>
    <label class="form-check-label" for="variableIsItem">The player can take and drop it</label>
  </div>
{/if}
{#if isItem}
  <div class="row gx-2">
    <div class="col-6">{@render textField("itemName", "What the player types, e.g. coins", itemName, nameError)}</div>
    <div class="col-6">{@render textField("itemSingular", "For only one, e.g. coin", itemSingular)}</div>
  </div>
  {@render textField("oneText", "Text for only one, e.g. a gold coin", oneText)}
  <div class="small text-muted mb-2">
    The value is what the main character carries. The text in the inventory also describes the amounts in the other places.
  </div>
  <div role="group" aria-label="Amounts in the locations">
    <div class="small text-muted mb-1">In the locations, in the inventories of the characters and in the things</div>
    {#each amounts as { locationId, amount }, index (index)}
      <div class="row gx-2">
        <div class="col-7">
          <div class="form-floating mb-2">
            <select
              id="variable-location-{index}"
              class="form-select"
              value={locationId === null ? "" : String(locationId)}
              onchange={(e) => updateAmount(index, { locationId: e.currentTarget.value ? Number(e.currentTarget.value) : null })}>
              <option value=""></option>
              {#each locations.filter(({ id }) => isFree(id, index)) as location (location.id)}
                <option value={String(location.id)}>{location.name}</option>
              {/each}
            </select>
            <label for="variable-location-{index}">Location</label>
          </div>
        </div>
        <div class="col-4">
          <div class="form-floating mb-2">
            <input
              type="number"
              min="0"
              step="1"
              class={["form-control", { "is-invalid": amount === null }]}
              id="variable-amount-{index}"
              value={amount}
              oninput={(e) => updateAmount(index, { amount: toAmount(e.currentTarget) })}
              placeholder="Amount">
            <label for="variable-amount-{index}">Amount</label>
          </div>
        </div>
        <div class="col-1 d-flex align-items-center mb-2">
          <button
            type="button"
            class="btn btn-sm btn-outline-danger"
            aria-label="Remove"
            title="Remove"
            onclick={() => onChange({ amounts: amounts.filter((_, i) => i !== index) })}><i class="bi bi-x-lg" aria-hidden="true"></i></button>
        </div>
      </div>
    {/each}
    <button
      type="button"
      class="btn btn-sm btn-outline-primary mb-2"
      onclick={() => onChange({ amounts: [...amounts, { locationId: null, amount: 1 }] })}>Add amount in a location</button>
  </div>
  {#if isGiveTaken}
    <div class="small text-warning mb-2">
      This story uses the word "give" for something else, so the player cannot give it to a character.
    </div>
  {:else}
    <div class="small text-muted mb-2">
      A character accepts it only if one of its statuses has a consequence for when it receives it.
    </div>
  {/if}
{/if}
