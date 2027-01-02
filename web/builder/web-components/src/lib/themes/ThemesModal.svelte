<svelte:options customElement="{{
  tag: "bwc-themes-modal",
  shadow: "none"
}}" />

<script>
import { untrack } from "svelte";
import {
  DEFAULT_FONT,
  DEFAULT_THEME,
  FONTS,
  MAX_THEME_NAME,
  THEMES,
  THEME_PARTS,
} from "../../../../../../aftertaste/brew/engine/utils/story-style.js";
import { chooseFile, saveToFile } from "../../../../../common/file-save.js";
import { ownThemes } from "../../../../core/own-themes.svelte.js";
import {
  COLOR_GROUPS,
  createThemeFile,
  findTheme,
  getCopyName,
  getNameError,
  getThemeKey,
  hasSameColors,
  parseThemeFile,
} from "../../../../core/theme-files.js";
import { toast } from "../../../../core/toast.svelte.js";
import GamePreview from "../edit/GamePreview.svelte";
import { hideEditModal } from "../utils.js";
import { themeManager } from "./theme-manager.svelte.js";

// The color themes: those of the author are created and changed here, and saved in the browser. The form which opens the panel
// says what it needs: see theme-manager.svelte.js
const PANEL_ID = "themesModalCanvas";
const SWATCHES = ["page", "frame", "background", "text", "description", "highlight"];

const request = $derived(themeManager.request);

const toReadyKey = (id) => `ready:${id}`;
const toOwnKey = ({ name }) => `own:${name}`;
const toStoryKey = (theme) => `story:${getThemeKey(theme)}`;

const readyEntries = Object.entries(THEMES).map(([id, { label, colors }]) => ({
  key: toReadyKey(id),
  id,
  theme: { name: label, colors },
}));
const ownEntries = $derived(ownThemes.list.map((theme) => ({ key: toOwnKey(theme), isOwn: true, theme })));
const storyEntries = $derived(
  (request?.getStoryThemes?.() ?? []).map((theme) => ({ key: toStoryKey(theme), isOfStory: true, theme }))
);
const entries = $derived([...readyEntries, ...ownEntries, ...storyEntries]);

let selectedKey = $state(toReadyKey(DEFAULT_THEME));
// another tab can delete the selected one
const selected = $derived(entries.find(({ key }) => key === selectedKey) ?? readyEntries[0]);

// The values of the fields, if the user changed them: { key, name, colors }, with the key of their theme
let edits = $state.raw(null);
const current = $derived(edits?.key === selected.key ? edits : selected.theme);
const isDirty = $derived(
  Boolean(selected.isOwn) && (current.name.trim() !== selected.theme.name || !hasSameColors(current, selected.theme))
);
const nameError = $derived.by(() => {
  if (!selected.isOwn) return "";
  const error = getNameError(
    current.name,
    ownThemes.list.filter((theme) => theme !== selected.theme)
  );
  return error && error[0].toUpperCase() + error.slice(1);
});

let font = $state(DEFAULT_FONT); // only of the preview

// each time that the panel opens
$effect(() => {
  if (!request) return;
  untrack(() => {
    const { font: ofForm = DEFAULT_FONT, theme = DEFAULT_THEME, ownTheme } = request.getStyle();
    font = ofForm;
    edits = null;
    selectedKey = ownTheme
      ? (entries.find((entry) => !entry.id && getThemeKey(entry.theme) === getThemeKey(ownTheme))?.key ?? selectedKey)
      : toReadyKey(theme);
  });
});

const canDiscardChanges = () => !isDirty || confirm("You have unsaved changes, and they will be lost. Do you want to continue?");

$effect(() => {
  const panel = document.getElementById(PANEL_ID);
  const handleHide = (event) => {
    if (!canDiscardChanges()) event.preventDefault();
  };
  const handleHidden = () => {
    edits = null;
    themeManager.request?.opener.focus(); // so that Escape closes its form
  };
  panel.addEventListener("hide.bs.offcanvas", handleHide);
  panel.addEventListener("hidden.bs.offcanvas", handleHidden);
  return () => {
    panel.removeEventListener("hide.bs.offcanvas", handleHide);
    panel.removeEventListener("hidden.bs.offcanvas", handleHidden);
  };
});

/** After a click on a button which is then disabled or missing: without the focus in the panel, Escape would not close it */
const keepFocus = () => document.getElementById(PANEL_ID).focus();

const edit = (values) => {
  const { name, colors } = current;
  edits = { name, colors, ...values, key: selected.key };
};

const select = (key) => {
  if (key === selected.key || !canDiscardChanges()) return;
  edits = null;
  selectedKey = key;
};

/** Runs something which the user chose, and shows why it fails */
const run = (action) => async () => {
  try {
    await action();
  } catch (error) {
    if (error.name === "AbortError") return; // the user closed the file picker
    console.error("Error with the themes:", error);
    alert(`Failed: ${error.message}`);
  }
};

const discard = () => {
  edits = null;
  keepFocus();
};

const save = () => {
  const before = selected.theme;
  const after = ownThemes.update(before.name, current);
  edits = null;
  selectedKey = toOwnKey(after);
  request.onChange(before, after);
  keepFocus();
  toast.show("palette", `Theme "${after.name}" saved in this browser`);
};

/** Adds the selected theme to those of the author, who can change only them */
const duplicate = () => {
  const { theme, isOfStory } = selected;
  const isNameFree = !getNameError(theme.name, ownThemes.list);
  const name = isOfStory && isNameFree ? theme.name : getCopyName(theme.name, ownThemes.list);
  ownThemes.add({ name, colors: { ...theme.colors } });
  selectedKey = toOwnKey({ name });
  toast.show("palette", `Theme "${name}" added to your themes`);
};

const remove = () => {
  const { theme } = selected;
  if (!confirm(`Do you want to delete the theme "${theme.name}" from this browser? The stories which have it keep their copy.`)) return;
  ownThemes.delete(theme.name);
  edits = null;
  selectedKey = toReadyKey(DEFAULT_THEME);
  request.onChange(theme, null);
  keepFocus();
};

const use = () => {
  request.onUse(selected.id ?? selected.theme);
  hideEditModal(PANEL_ID);
};

const describe = (themes) => (themes.length === 1 ? `Theme "${themes[0].name}"` : `${themes.length} themes`);

const exportThemes = async (themes, fileName) => {
  await saveToFile(fileName, ".json", createThemeFile(themes));
  toast.show("palette", `${describe(themes)} exported`);
};

const toFileName = (name) => `${name.replace(/[\\/:*?"<>|]+/g, "-")}-theme.json`;

const importThemes = async () => {
  if (!canDiscardChanges()) return;
  const { file } = await chooseFile(".json");
  let themes = parseThemeFile(await file.text());
  const findDifferent = () =>
    themes
      .map((after) => ({ before: findTheme(ownThemes.list, after.name), after }))
      .filter(({ before, after }) => before && !hasSameColors(before, after));
  let different = findDifferent();
  if (different.length > 0) {
    const names = different.map(({ before }) => `"${before.name}"`).join(", ");
    // "Cancel" keeps them, and imports the others
    if (!confirm(`You already have these themes, with other colors: ${names}. Do you want to replace them?`)) {
      themes = themes.filter((theme) => !different.some(({ after }) => after === theme));
      different = [];
    }
  }
  if (themes.length === 0) return;
  ownThemes.add(...themes);
  edits = null;
  selectedKey = toOwnKey(themes[0]);
  for (const { before, after } of different) request.onChange(before, after);
  toast.show("palette", `${describe(themes)} imported`);
};
</script>

<style>
#themesModalCanvas {
  width: min(1500px, 95vw);
}

.theme-columns {
  align-items: start;
  display: grid;
  gap: 1.5rem;
  grid-template-columns: 15rem minmax(19rem, 1fr) minmax(24rem, 1.3fr);
}

@media (max-width: 1100px) {
  .theme-columns {
    grid-template-columns: 15rem 1fr;
  }

  .theme-preview {
    grid-column: 1 / -1;
  }
}

h6 {
  font-size: 0.875rem;
}

.swatches {
  border: 1px solid var(--bs-border-color);
  border-radius: 4px;
  display: flex;
  flex: none;
  height: 1.25rem;
  overflow: hidden;
  width: 4.5rem;
}

.swatches span {
  flex: 1;
}

.theme-name {
  overflow-wrap: anywhere;
}

.colors {
  display: grid;
  gap: 4px 20px;
  grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
}

.color {
  align-items: center;
  display: flex;
  gap: 8px;
}

.color input {
  flex: none;
  padding: 3px;
  width: 42px;
}

.color label {
  flex: 1;
}
</style>

{#snippet themeList(title, items, empty = "")}
  {#if items.length > 0 || empty}
    <section class="mb-3" aria-label={title}>
      <h6>{title}</h6>
      <div class="list-group">
        {#each items as { key, theme } (key)}
          <button
            type="button"
            class={["list-group-item list-group-item-action d-flex align-items-center gap-2 px-2", { active: key === selected.key }]}
            aria-pressed={key === selected.key}
            onclick={() => select(key)}>
            <span class="swatches" aria-hidden="true">
              {#each SWATCHES as part (part)}<span style:background-color={theme.colors[part]}></span>{/each}
            </span>
            <span class="theme-name small">{theme.name}</span>
          </button>
        {/each}
      </div>
      {#if items.length === 0}<div class="small text-muted">{empty}</div>{/if}
    </section>
  {/if}
{/snippet}

<div class="offcanvas offcanvas-end" tabindex="-1" id="themesModalCanvas" aria-labelledby="themesModalCanvasLabel">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title text-light flex-grow-1" id="themesModalCanvasLabel">
      <i class="bi bi-palette me-2" aria-hidden="true"></i>Color themes
    </h5>
    <div class="d-flex align-items-center gap-2">
      <small class={["text-warning me-2", { invisible: !isDirty }]}>You have unsaved changes</small>
      <button type="button" class="btn btn-sm btn-outline-secondary" disabled={!isDirty} onclick={discard}>
        Discard changes
      </button>
      <button type="button" class="btn btn-sm btn-primary" disabled={!isDirty || Boolean(nameError)} onclick={run(save)}>
        Save
      </button>
    </div>
    <button type="button" class="ms-3 btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
  </div>
  <div class="offcanvas-body pt-0 px-1">
    <div class="bwc-edit-form pt-3">
      {#if request}
        <div class="theme-columns">
          <div>
            {@render themeList("My themes", ownEntries, "None yet. Duplicate a theme to create one.")}
            {@render themeList("Only in this story", storyEntries)}
            {@render themeList("Ready-made", readyEntries)}
            <div class="d-flex flex-wrap gap-2">
              <button type="button" class="btn btn-sm btn-outline-secondary" onclick={run(importThemes)}>Import…</button>
              <button
                type="button"
                class="btn btn-sm btn-outline-secondary"
                disabled={ownThemes.list.length === 0}
                onclick={run(() => exportThemes(ownThemes.list, "aftertaste-themes.json"))}>Export all my themes</button>
            </div>
          </div>

          <div>
            <fieldset disabled={!selected.isOwn}>
              <div class="form-floating mb-2">
                <input
                  type="text"
                  class={["form-control", { "is-invalid": nameError }]}
                  id="theme-name"
                  autocomplete="off"
                  maxlength={MAX_THEME_NAME}
                  value={current.name}
                  oninput={(event) => edit({ name: event.currentTarget.value })}>
                <label for="theme-name">Name of the theme</label>
                {#if nameError}<div class="invalid-feedback">{nameError}</div>{/if}
              </div>
            </fieldset>
            <div class="d-flex flex-wrap gap-2 mb-2">
              <button
                type="button"
                class="btn btn-sm btn-primary"
                disabled={isDirty || request.canUse?.() === false}
                onclick={use}>{request.useLabel}</button>
              <button type="button" class="btn btn-sm btn-outline-primary" disabled={isDirty} onclick={run(duplicate)}>
                {selected.isOfStory ? "Add to my themes" : "Duplicate"}
              </button>
              {#if !selected.id}
                <button
                  type="button"
                  class="btn btn-sm btn-outline-secondary"
                  disabled={isDirty}
                  onclick={run(() => exportThemes([selected.theme], toFileName(selected.theme.name)))}>Export</button>
              {/if}
              {#if selected.isOwn}
                <button type="button" class="btn btn-sm btn-outline-danger" onclick={run(remove)}>Delete</button>
              {/if}
            </div>
            <p class="small text-muted">
              {#if selected.isOwn}
                Your themes are in this browser: export them to keep a copy. Each story has its own copy of its theme, which does
                not change with yours.
              {:else if selected.isOfStory}
                You do not have this theme, or yours has other colors. To change it, add it to your themes.
              {:else}
                This theme is ready-made. To change its colors, duplicate it.
              {/if}
            </p>
            <fieldset disabled={!selected.isOwn}>
              {#each Object.entries(COLOR_GROUPS) as [title, parts] (title)}
                <section class="mb-3" aria-label={title}>
                  <h6>{title}</h6>
                  <div class="colors">
                    {#each parts as part (part)}
                      <div class="color">
                        <input
                          type="color"
                          class="form-control form-control-sm form-control-color"
                          id="theme-{part}"
                          value={current.colors[part]}
                          oninput={(event) => edit({ colors: { ...current.colors, [part]: event.currentTarget.value } })}>
                        <label for="theme-{part}">{THEME_PARTS[part]}</label>
                        <code class="text-muted">{current.colors[part]}</code>
                      </div>
                    {/each}
                  </div>
                </section>
              {/each}
            </fieldset>
          </div>

          <div class="theme-preview">
            <!-- the name can be wrong while the user writes it -->
            <GamePreview style={{ font, ownTheme: { name: "Preview", colors: current.colors } }} title={request.title} />
            <div class="form-floating mt-3">
              <select class="form-select" id="theme-font" aria-describedby="theme-font-hint" bind:value={font}>
                {#each Object.entries(FONTS) as [id, { label }] (id)}
                  <option value={id}>{label}</option>
                {/each}
              </select>
              <label for="theme-font">Font of the preview</label>
            </div>
            <div class="small text-muted mt-1" id="theme-font-hint">
              Only to try the colors with it: the font is not a part of the theme.
            </div>
          </div>
        </div>
      {/if}
    </div>
  </div>
</div>
