<script>
// A choice between two values of a status, which the other statuses inherit from the initial one: see light.js in the engine
let {
  id,
  label,
  texts, // by value: { false: "No", true: "Yes" }
  value = null, // true, false, or null if it is inherited
  inherited = null, // the value of the initial status, or null if this is the initial one
  onChange = (value) => {}
} = $props();

const isInitial = $derived(inherited === null);
const selected = $derived(value === null && !isInitial ? "" : String(value ?? false));
</script>

<div class="form-floating">
    <select
        class="form-select"
        {id}
        value={selected}
        onchange={({ currentTarget }) => onChange(currentTarget.value === "" ? null : currentTarget.value === "true")}>
        {#if !isInitial}
            <option value="">Inherited: {texts[inherited].toLowerCase()}</option>
        {/if}
        <option value="false">{texts.false}</option>
        <option value="true">{texts.true}</option>
    </select>
    <label for={id}>{label}</label>
</div>
