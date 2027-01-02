<svelte:options customElement="{{
  tag: "bwc-preferences-modal",
  shadow: "none"
}}" />

<script>
import { onMount } from "svelte";
import * as preferencesStore from "../../../../common/preferences.js";
import { PREFERENCE_TEXTS } from "../../../core/builder-preferences-init-service.js";
import { DEFAULT_THEME } from "../../../../../aftertaste/brew/engine/utils/story-style.js";
import { ownThemes } from "../../../core/own-themes.svelte.js";
import GamePreview from "./edit/GamePreview.svelte";
import { themeManager } from "./themes/theme-manager.svelte.js";

const THEME_KEY = "builder.game-theme";

let preferences = {};
let editedPreferences = $state.raw({});
let errorMessage = $state("");

// Set a preference
function setPreference(key, value) {
  try {
    preferencesStore.set(key, value);
    return true;
  } catch (error) {
    console.error("Error setting preference:", error);
    return false;
  }
}

// Load preferences
function loadPreferences() {
  preferences = preferencesStore.getAll();
  // Create a deep copy for editing
  editedPreferences = JSON.parse(JSON.stringify(preferences));
  errorMessage = "";
}

// Load preferences on mount and when modal is shown
onMount(() => {
  loadPreferences();
  
  // Reload preferences when modal is shown
  const element = document.getElementById("preferencesModalCanvas");
  if (element) {
    element.addEventListener("shown.bs.offcanvas", loadPreferences);
    
    // Cleanup on unmount
    return () => {
      element.removeEventListener("shown.bs.offcanvas", loadPreferences);
    };
  }
});

// Helper to get checked value from checkbox event
function getCheckedValue(e) {
  return (e.target instanceof HTMLInputElement) ? e.target.checked : false;
}

function handleChange(key, value) {
  errorMessage = "";
  editedPreferences = { ...editedPreferences, [key]: value };
}

const gameStyle = $derived({
  font: editedPreferences["builder.game-font"],
  ...ownThemes.toStyle(editedPreferences[THEME_KEY]),
});

const manageThemes = ({ currentTarget }) =>
  themeManager.open({
    opener: currentTarget,
    getStyle: () => gameStyle,
    useLabel: "Use for the new stories",
    onUse: (theme) => handleChange(THEME_KEY, ownThemes.toPreference(theme)),
    // the saved preference follows its theme by itself
    onChange: (before, after) => {
      if (editedPreferences[THEME_KEY] === ownThemes.toPreference(before)) {
        handleChange(THEME_KEY, ownThemes.toPreference(after ?? DEFAULT_THEME));
      }
    },
  });

// A wrong number stays as the text which the user is writing
const parseNumber = (text) => (/^\s*\d+\s*$/.test(text) ? Number(text) : text);

const isWrong = (key) => PREFERENCE_TEXTS[key].isValid?.(editedPreferences[key]) === false;
const canSave = $derived(!Object.keys(PREFERENCE_TEXTS).some(isWrong));

// Save all preferences
function savePreferences() {
  errorMessage = "";
  
  // Save each preference
  for (const key in editedPreferences) {
    if (!setPreference(key, editedPreferences[key])) {
      errorMessage = `Failed to save preference: ${key}`;
      return;
    }
  }
  
  // Reload preferences to reflect saved state
  preferences = preferencesStore.getAll();
  editedPreferences = JSON.parse(JSON.stringify(preferences));
  
  // Close the modal
  const element = document.getElementById("preferencesModalCanvas");
  // @ts-ignore - Bootstrap is available globally
  if (element && typeof bootstrap !== "undefined") {
    // @ts-ignore - Bootstrap is available globally
    const offcanvasInstance = bootstrap.Offcanvas.getInstance(element);
    if (offcanvasInstance) {
      offcanvasInstance.hide();
    }
  }
}

</script>

<style>
#preferencesModalCanvas.md {
  width: 50vw;
}

.preference-item {
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.5rem;
  min-height: 2.5rem;
  border-radius: 0.25rem;
}

.preference-item:hover {
  background-color: #334;
}

.preference-item:last-child {
  border-bottom: none;
}

.preference-key {
  font-weight: 400;
  color: #fafafa;
  font-size: 1rem;
}

.preference-key-container {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.preference-number {
  flex: 0 0 8rem;
}

.preference-option {
  flex: 0 0 15rem;
}

.error-message {
  color: #dc3545;
  font-size: 0.875rem;
  margin-top: 0.5rem;
}
</style>

<div class="offcanvas offcanvas-end md" tabindex="-1" id="preferencesModalCanvas" aria-labelledby="preferencesModalCanvasLabel">
  <div class="offcanvas-header">
    <div class="d-flex justify-content-start align-items-center flex-grow-1">
      <h5 class="offcanvas-title" id="preferencesModalCanvasLabel">
        <span class="text-light">Preferences</span>
      </h5>
    </div>
    <button type="button" class="ms-3 btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
  </div>
  <div class="offcanvas-body pt-0 px-1">
    <div class="bwc-edit-form">
      {#each Object.entries(PREFERENCE_TEXTS) as [key, { description, hint, isValid, error, getOptions }]}
        {const value = $derived(editedPreferences[key] === true)}
        <div class="preference-item">
          <div class="preference-key-container">
            <div class="preference-key">{description}</div>
            <small class="text-muted" id="pref-hint-{key}">{hint}</small>
          </div>
          {#if getOptions}
            <div class="preference-option">
              <select
                class="form-select"
                id="pref-{key}"
                aria-label={description}
                aria-describedby="pref-hint-{key}"
                onchange={(e) => handleChange(key, e.currentTarget.value)}>
                {#each getOptions() as { value, label } (value)}
                  <option {value} selected={value === editedPreferences[key]}>{label}</option>
                {/each}
              </select>
              {#if key === THEME_KEY}
                <button type="button" class="btn btn-sm btn-outline-primary mt-2 w-100" onclick={manageThemes}>Manage themes</button>
              {/if}
            </div>
          {:else if isValid}
            <div class="preference-number">
              <input
                class={["form-control", { "is-invalid": isWrong(key) }]}
                type="text"
                inputmode="numeric"
                autocomplete="off"
                id="pref-{key}"
                aria-label={description}
                aria-describedby="pref-hint-{key}"
                value={editedPreferences[key]}
                oninput={(e) => handleChange(key, parseNumber(e.currentTarget.value))}
              />
              {#if isWrong(key)}
                <div class="invalid-feedback">{error}</div>
              {/if}
            </div>
          {:else}
          <div class="form-check form-switch">
            <input
              class="form-check-input"
              type="checkbox"
              id="pref-{key}"
              aria-describedby="pref-hint-{key}"
              checked={value}
              onchange={(e) => handleChange(key, getCheckedValue(e))}
            />
            <label class="form-check-label text-light" for="pref-{key}">
              {value ? "Enabled" : "Disabled"}
            </label>
          </div>
          {/if}
        </div>
      {/each}
      <div class="p-2">
        <GamePreview style={gameStyle} />
      </div>

      {#if errorMessage}
        <div class="error-message">{errorMessage}</div>
      {/if}
      
      <div class="d-flex justify-content-end mt-3 gap-2">
        <button
          type="button"
          class="btn btn-secondary"
          data-bs-dismiss="offcanvas"
        >
          Cancel
        </button>
        <button
          type="button"
          class="btn btn-primary"
          disabled={!canSave}
          onclick={savePreferences}
        >
          Save
        </button>
      </div>
    </div>
  </div>
</div>

