<script>
import {
  describeRange,
  findGaps,
  getWordsError,
} from "../../../../../../aftertaste/brew/engine/utils/variable-words.js";

// The words which the texts can show instead of the number of a variable, for ranges of values
let {
  words = [], // { from, to, text }. An end which is not a number yet is the text which the author is writing
  hasTitle = true, // false if it is in a section with the same title
  onChange = (words) => {}
} = $props();

const error = $derived(getWordsError(words));
const gaps = $derived(error ? [] : findGaps(words));

const update = (index, data) => onChange(words.map((range, i) => (i === index ? { ...range, ...data } : range)));

/** The new range starts where the others end */
const add = () => {
  const ends = words.map(({ to }) => to).filter(Number.isSafeInteger);
  onChange([...words, { from: ends.length > 0 ? Math.max(...ends) + 1 : null, to: null, text: "" }]);
};

const parseEnd = (text) => {
  if (text.trim() === "") return null;
  return /^\s*-?\d+\s*$/.test(text) ? Number(text) : text;
};
</script>

{#snippet endField(index, name, label)}
  <div class="col-3">
    <div class="form-floating">
      <input
        type="text"
        inputmode="numeric"
        id="variableWords-{index}-{name}"
        class={["form-control", { "is-invalid": typeof words[index][name] === "string" }]}
        value={words[index][name]}
        oninput={(e) => update(index, { [name]: parseEnd(e.currentTarget.value) })}
        autocomplete="off"
        title="A whole number. Empty: no limit"
        placeholder={label}>
      <label for="variableWords-{index}-{name}">{label}</label>
    </div>
  </div>
{/snippet}

<div class={["mb-2", { "mt-3": hasTitle }]} role="group" aria-label="Words for the values">
  {#if hasTitle}<h6 class="mb-1">Words for the values</h6>{/if}
  {#each words as range, index (index)}
    <div class="row gx-2 mb-2 align-items-center" role="group" aria-label="Words {index + 1}">
      {@render endField(index, "from", "From")}
      {@render endField(index, "to", "To")}
      <div class="col">
        <div class="form-floating">
          <input
            type="text"
            id="variableWords-{index}-text"
            class="form-control"
            value={range.text}
            oninput={(e) => update(index, { text: e.currentTarget.value })}
            autocomplete="off"
            placeholder="Words">
          <label for="variableWords-{index}-text">Words</label>
        </div>
      </div>
      <div class="col-auto">
        <button
          type="button"
          class="btn btn-sm btn-outline-danger"
          aria-label="Remove"
          title="Remove"
          onclick={() => onChange(words.filter((_, i) => i !== index))}><i class="bi bi-x-lg" aria-hidden="true"></i></button>
      </div>
    </div>
  {/each}
  {#if error}
    <div class="small text-danger mb-2">{error}</div>
  {:else if gaps.length > 0}
    <div class="small text-warning mb-2">No words for {gaps.map(describeRange).join(", ")}: the number is shown</div>
  {/if}
  <button type="button" class="btn btn-sm btn-outline-primary" onclick={add}>Add words</button>
</div>
