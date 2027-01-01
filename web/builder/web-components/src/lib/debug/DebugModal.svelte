<svelte:options customElement="{{
  tag: "bwc-debug-modal",
  shadow: "none"
}}" />

<script>
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import {
  createScript,
  getLastScript,
  getScriptName,
  isScriptChanged,
  openScript,
  rememberScript,
  saveScript,
} from "../../../../core/script/script-files.js";
import { storyFile } from "../../../../core/story-file.svelte.js";
import ScriptEditor from "./ScriptEditor.svelte";
import ScriptFileButtons from "./ScriptFileButtons.svelte";

let {
  // opens the game with a script: see script-files.js. Rejects if it cannot be done
  debug = async (script) => {},
} = $props();

let script = $state.raw(createScript(""));
let version = $state(0); // changes when another script is shown
let isBusy = $state(false);
let isShown = $state(false);
let error = $state("");

const storyId = $derived(dataMap.get("story")?.descriptor?.refId?.artifactId ?? "story");
// the numbers are not in the vocabulary
const words = $derived((dataMap.get("word") ?? []).filter(({ text }) => text));
const defaultName = $derived(getScriptName(storyFile.name?.replace(/\.zip$/i, "") ?? storyId));
const isDirty = $derived(isScriptChanged(script));

function show(newScript) {
  script = newScript;
  version++;
}

/** Runs an action of a button, one at a time. Closing a file picker is not an error */
async function run(action) {
  if (isBusy) return;
  isBusy = true;
  error = "";
  try {
    await action();
  } catch (e) {
    if (e.name !== "AbortError") error = e.message;
  } finally {
    isBusy = false;
  }
}

const canDiscard = () => !isDirty || confirm("The script has unsaved changes, and they will be lost. Do you want to continue?");

const remember = () => rememberScript(storyId, script);

// The editor appears only with its script, or what is written in the meantime would be lost
const handleShow = () =>
  run(async () => {
    try {
      show(await getLastScript(storyId, defaultName));
    } finally {
      isShown = true;
    }
  });

const handleHide = () => {
  isShown = false;
  // nothing is lost: the text will be here the next time
  remember().catch((e) => console.error("Failed to remember the script:", e));
};

const handleNew = () => canDiscard() && show(createScript(defaultName));

const handleOpen = () => canDiscard() && run(async () => show(await openScript()));

const handleName = ({ currentTarget }) => {
  const name = currentTarget.value.trim();
  script = { ...script, name: name ? getScriptName(name) : defaultName };
  // also if the name of the script did not change
  currentTarget.value = script.name;
};

const handleSave = (isNewFile) =>
  run(async () => {
    const changes = await saveScript(script, { isNewFile });
    script = { ...script, ...changes };
    await remember();
  });

const handleDebug = () =>
  run(async () => {
    await remember();
    await debug(script);
    // @ts-ignore - Bootstrap is available globally
    bootstrap.Modal.getInstance("#debugModalCanvas")?.hide();
  });

const listen = (node) => {
  node.addEventListener("show.bs.modal", handleShow);
  node.addEventListener("hide.bs.modal", handleHide);
  return () => {
    node.removeEventListener("show.bs.modal", handleShow);
    node.removeEventListener("hide.bs.modal", handleHide);
  };
};
</script>

<style>
.editor {
  height: 45vh;
}
.script-name {
  max-width: 260px;
}
</style>

<div class="modal" tabindex="-1" id="debugModalCanvas" aria-labelledby="debugModalLabel" {@attach listen}>
  <div class="modal-dialog modal-dialog-centered modal-lg">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title" id="debugModalLabel">Debug the story</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body">
        <div class="d-flex align-items-center gap-2 mb-2">
          <button type="button" class="btn btn-sm btn-outline-light" disabled={isBusy} onclick={handleNew}>New</button>
          <button type="button" class="btn btn-sm btn-outline-light text-nowrap" disabled={isBusy} onclick={handleOpen}
            >Open...</button
          >
          <input
            class="script-name form-control form-control-sm"
            aria-label="Script file name"
            spellcheck="false"
            value={script.name}
            onchange={handleName}
          />
          <small class="text-warning text-nowrap">{isDirty ? "unsaved changes" : ""}</small>
          <div class="ms-auto d-flex gap-2">
            <ScriptFileButtons {script} {isBusy} save={handleSave} />
          </div>
        </div>
        <div class="editor border rounded overflow-hidden">
          {#if isShown}
            {#key version}
              <ScriptEditor
                text={script.text}
                breakpoints={script.breakpoints}
                label="Game script"
                getWords={() => words}
                onChange={(text) => (script = { ...script, text })}
                onBreakpoints={(breakpoints) => (script = { ...script, breakpoints })}
              />
            {/key}
          {/if}
        </div>
        <small class="text-muted">
          One command per line. What follows a # is a comment, and a command after a @ is expected to fail. Click next to a line number to add a breakpoint. While debugging, Alt+Enter (Option+Enter on a Mac) runs the command under the cursor.
        </small>
        {#if error}<div class="alert alert-danger py-2 mt-2 mb-0" role="alert">{error}</div>{/if}
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-primary" disabled={isBusy} onclick={handleDebug}>Start debugging</button>
      </div>
    </div>
  </div>
</div>
