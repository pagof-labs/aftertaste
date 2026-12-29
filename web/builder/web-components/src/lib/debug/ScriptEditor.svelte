<script>
import { untrack } from "svelte";
import { createScriptEditor } from "./script-editor.js";

// Use {#key} to show another script, or the user could undo the change
let {
  text = "",
  breakpoints = [],
  label = "Script",
  progress = null, // { next, done, failed, unexpected }: the numbers of the lines. Always, or never
  getWords = () => [], // the rows of the words, for the suggestions
  onRunLine = null, // (line) => whether the command could be run. Alt+Enter calls it
  onChange = (text) => {},
  onBreakpoints = (lines) => {},
} = $props();

let editor = $state.raw(null);

const attach = (node) => {
  const created = untrack(() => {
    // the properties cannot be read any more when the component is removed, but the suggestions can still be on their way
    const getRows = getWords;
    return createScriptEditor(node, {
      text,
      breakpoints,
      hasProgress: Boolean(progress),
      label,
      getWords: () => getRows().map(({ text, type }) => ({ text, detail: String(type).replace(/_/g, " ").trim() })),
      onRunLine: onRunLine && ((line) => onRunLine(line)),
      onChange: (text) => onChange(text),
      onBreakpoints: (lines) => onBreakpoints(lines),
    });
  });
  editor = created;
  node.addEventListener("keydown", handleKeydown);
  return () => {
    node.removeEventListener("keydown", handleKeydown);
    created.destroy();
  };
};

$effect(() => {
  editor?.setText(text, breakpoints);
  if (progress) editor?.showProgress(progress);
});

/**
 * An Escape which closed the suggestions or the search must not close the modal. Not with `onkeydown`: Svelte would call it
 * after the listener of the modal
 */
const handleKeydown = (event) => {
  if (event.key === "Escape" && event.defaultPrevented) event.stopPropagation();
};
</script>

<style>
div {
  height: 100%;
}
</style>

<div {@attach attach}></div>
