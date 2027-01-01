<script module>
export const FORM_SECTIONS = Symbol("form-sections");
</script>

<script>
import { setContext } from "svelte";

// The sections of a form: each one is a FormSection, and opening one closes the others
let { children } = $props();

const uid = $props.id();
const id = `form-sections-${uid}`;
setContext(FORM_SECTIONS, id);
</script>

<div class="accordion accordion-flush" {id}>
  {@render children()}
</div>
