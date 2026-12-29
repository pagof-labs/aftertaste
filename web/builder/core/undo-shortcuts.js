import { dataMap } from "./db/data-map.svelte.js";
import { redo, undo } from "./entities/entity-utils.js";

// Their edits are based on the story as it is now, and are not saved yet
const FORMS = ".offcanvas.show, .modal.show, .exit-form";
const TEXT_FIELDS = "input:not([type=checkbox], [type=radio], [type=button]), textarea, [contenteditable=true]";

/**
 * Ctrl+Z and Ctrl+Shift+Z, or Cmd on macOS, for the changes of the story. In a text field, or while a form is open, they keep
 * their normal meaning
 */
export function installUndoShortcuts() {
  window.addEventListener("keydown", (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.isComposing || event.key.toLowerCase() !== "z") return;
    if (!dataMap.get("story") || event.target.closest?.(TEXT_FIELDS) || document.querySelector(FORMS)) return;
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  });
}
