<script>
import { isScriptChanged } from "../../../../core/script/script-files.js";

let {
  script, // see script-files.js
  isBusy = false,
  save = (isNewFile) => {},
} = $props();
</script>

<button
  type="button"
  class="btn btn-sm btn-outline-primary text-nowrap"
  disabled={isBusy || !isScriptChanged(script)}
  onclick={() => save(false)}>Save</button
>
<button type="button" class="btn btn-sm btn-outline-primary text-nowrap" disabled={isBusy} onclick={() => save(true)}
  >Save as...</button
>
