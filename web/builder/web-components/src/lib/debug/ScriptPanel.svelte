<svelte:options customElement="{{
  tag: "bwc-script-panel",
  shadow: "none"
}}" />

<script>
import VariableName from "../VariableName.svelte";
import { getAutomaticVariables } from "../../../../core/automatic-variables.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";
import { GAME_TAB, showTab } from "../../../../../common/live-link.js";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import { isScriptChanged, rememberScript, saveScript } from "../../../../core/script/script-files.js";
import SaveScriptQuestion from "./SaveScriptQuestion.svelte";
import ScriptEditor from "./ScriptEditor.svelte";
import ScriptFileButtons from "./ScriptFileButtons.svelte";
// the page of the game has it too, without a bundle
import controlsStyle from "../../../../../common/debug-controls.css?inline";

const HEIGHT = "200px";
const BAR_HEIGHT = "42px";

let isCollapsed = $state(false);
let isBusy = $state(false);
let isExiting = $state(false); // while the user is asked whether to save the script

const runner = $derived(liveMode.isOn ? liveMode.runner : null);
const script = $derived(runner && liveMode.script);
const isShown = $derived(Boolean(runner || liveMode.notice));
const height = $derived(isCollapsed || !runner ? BAR_HEIGHT : HEIGHT);
const progress = $derived(
  runner && { next: runner.position, done: runner.done, failed: runner.failed, unexpected: runner.unexpected }
);
const words = $derived((dataMap.get("word") ?? []).filter(({ text }) => text));
const variables = $derived.by(() => {
  if (!runner) return [];
  const written = new Map((liveMode.getWritten("variable") ?? []).map(({ id, value }) => [id, value]));
  return (dataMap.get("variable") ?? [])
    .map(({ id, name, value }) => ({ id, name, value, initialValue: written.get(id) }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
});
const automaticVariables = $derived(runner ? getAutomaticVariables() : []);
const storyId = $derived(dataMap.get("story")?.descriptor?.refId?.artifactId ?? "story");

// The rest of the page, and the forms, end where the panel starts: see app.css
$effect(() => {
  const { style } = document.documentElement;
  if (isShown) style.setProperty("--script-panel-height", height);
  return () => style.removeProperty("--script-panel-height");
});

// Nothing is lost when the session ends: the text will be in the window of "Debug"
$effect(() => {
  if (script) rememberScript(storyId, script).catch((e) => console.error("Failed to remember the script:", e));
});

/** An open form keeps the focus inside itself, by listening to this event on the document. Svelte would be too late */
const keepFocus = (node) => {
  const stop = (event) => event.stopPropagation();
  node.addEventListener("focusin", stop);
  return () => node.removeEventListener("focusin", stop);
};

/** Returns whether it was saved */
async function save(isNewFile) {
  if (isBusy) return false;
  isBusy = true;
  try {
    // the game can end the session in the meantime
    const saved = liveMode.unsavedScript ?? script;
    const changes = await saveScript(saved, { isNewFile });
    if (runner) liveMode.markScriptSaved(changes);
    else await rememberScript(storyId, { ...saved, ...changes });
    return true;
  } catch (error) {
    // the user closed the file picker
    if (error.name !== "AbortError") alert(`Unable to save the script: ${error.message}`);
    return false;
  } finally {
    isBusy = false;
  }
}

function exit() {
  if (isScriptChanged(script)) isExiting = true;
  else liveMode.exit();
}

/** After the answer. The game can have ended the session already */
function finishExit() {
  isExiting = false;
  if (liveMode.unsavedScript) liveMode.unsavedScript = null;
  else liveMode.exit();
}

const saveAndExit = async () => {
  if (await save(false)) finishExit();
};
</script>

<svelte:head>
  <svelte:element this={"style"}>{controlsStyle}</svelte:element>
</svelte:head>

<style>
.script-panel {
  background-color: #181818;
  border-top: 2px solid #dc3545;
  bottom: 0;
  left: 0;
  position: fixed;
  right: 0;
  z-index: 1046; /* over the forms, and their backdrop, but under the modals */
}
.bar {
  height: 40px;
}
.sign {
  color: #ff6b78;
}
.editor {
  height: calc(100% - 40px);
}
.script {
  min-width: 0; /* the long lines scroll inside the editor */
}
.variables {
  border-left: 1px solid #444;
  overflow-y: auto;
  width: 220px;
}
</style>

<!-- not disabled while a command is executed: it would lose the focus at each step -->
{#snippet control(label, icon, color, action, isEnabled = true)}
  <button
    type="button"
    class="text-{color}"
    title={label}
    aria-label={label}
    aria-disabled={!isEnabled}
    onclick={() => isEnabled && action()}><i class="bi bi-{icon}" aria-hidden="true"></i></button
  >
{/snippet}

{#if runner}
  <section class="script-panel" style:height aria-label="Debugger" {@attach keepFocus}>
    <div class="bar d-flex align-items-center gap-2 px-3">
      <strong
        class="sign text-nowrap"
        role="status"
        aria-label="Live mode"
        title="The builder shows the state of the game, and cannot change the story">&#9679; LIVE</strong
      >
      <span class="text-truncate" data-testid="script-name">{script.name}</span>
      <!-- it keeps its place, or the controls would move under the mouse -->
      <small class={["text-warning text-nowrap", { invisible: !isScriptChanged(script) }]}>unsaved changes</small>
      <ScriptFileButtons {script} {isBusy} {save} />
      <div class="debug-controls mx-3" role="group" aria-label="Debugger controls">
        {#if runner.isRunning}
          {@render control("Pause", "pause-fill", "primary", () => liveMode.pause())}
        {:else}
          {@render control("Run all", "caret-right-fill", "primary", () => liveMode.run(), runner.canStart)}
        {/if}
        {@render control("Next command", "chevron-right", "primary", () => liveMode.step(), runner.canStart)}
        {@render control("Restart", "arrow-counterclockwise", "success", () => liveMode.restart())}
        {@render control("Exit", "square-fill", "danger", exit)}
      </div>
      <button type="button" class="btn btn-sm btn-outline-primary text-nowrap" onclick={() => showTab(GAME_TAB)}
        >Open game</button
      >
      <button
        type="button"
        class="btn btn-sm btn-link text-light ms-auto"
        aria-label={isCollapsed ? "Expand script" : "Collapse script"}
        aria-expanded={!isCollapsed}
        onclick={() => (isCollapsed = !isCollapsed)}
        ><i class="bi {isCollapsed ? 'bi-chevron-up' : 'bi-chevron-down'}" aria-hidden="true"></i></button
      >
    </div>
    <div class="editor" hidden={isCollapsed}>
      <div class="d-flex h-100">
      <div class="script flex-grow-1 h-100">
      {#key runner}
        <ScriptEditor
          text={runner.text}
          breakpoints={runner.breakpoints}
          label="Running script"
          {progress}
          getWords={() => words}
          onRunLine={(line) => liveMode.runLine(line)}
          onChange={(text) => liveMode.editScript(text)}
          onBreakpoints={(lines) => (runner.breakpoints = lines)}
        />
      {/key}
      </div>
      {#if variables.length + automaticVariables.length > 0}
        <ul class="variables list-unstyled small flex-shrink-0 mb-0 px-3 py-1" aria-label="Variables">
          {#each variables as { id, name, value, initialValue } (id)}
            <li
              class="d-flex justify-content-between gap-2"
              title="Initial value: {initialValue}">
              <span class="text-truncate"><VariableName {name} /></span>
              <strong class={{ "text-warning": value !== initialValue }}>{value}</strong>
            </li>
          {/each}
          {#each automaticVariables as { name, value } (name)}
            <li class="d-flex justify-content-between gap-2" title="Automatic">
              <span class="text-truncate"><VariableName {name} /></span>
              <strong class="text-truncate">{value}</strong>
            </li>
          {/each}
        </ul>
      {/if}
      </div>
    </div>
  </section>
{:else if liveMode.notice}
  <section class="script-panel" style:height aria-label="Debugger" {@attach keepFocus}>
    <div class="bar d-flex align-items-center gap-2 px-3">
      <span class="text-info" role="status">{liveMode.notice}</span>
      <button
        type="button"
        class="btn-close btn-sm ms-auto"
        aria-label="Close the notice"
        onclick={() => (liveMode.notice = "")}></button>
    </div>
  </section>
{/if}

<!-- again if the game ends the session while it is open: then it cannot be cancelled -->
{#key liveMode.unsavedScript}
  <SaveScriptQuestion
    name={liveMode.unsavedScript?.name ?? (isExiting && runner ? script.name : null)}
    canCancel={!liveMode.unsavedScript}
    {isBusy}
    save={saveAndExit}
    discard={finishExit}
    cancel={() => (isExiting = false)}
  />
{/key}
