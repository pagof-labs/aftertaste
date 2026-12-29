<svelte:options customElement="{{
  tag: "bwc-builder-navbar",
  shadow: "none"
}}" />

<script>
import { isLiveLinkSupported } from "../../../../common/live-link.js";
import { liveMode } from "../../../core/live-mode.svelte.js";
import { unsavedChanges } from "../../../core/unsaved-changes.svelte.js";

let {
  loadStoryZip = () => {},
  saveStory = () => {},
  saveStoryAs = () => {},
  downloadWebBundle = () => {},
  newStory = () => {},
  playStory = () => {},
  goToGame = () => {},
  storyLoaded = false,
} = $props();

const showAboutModal = () => {
  const element = document.getElementById("aboutModalCanvas");
  // @ts-ignore - Bootstrap is available globally
  if (element && typeof bootstrap !== "undefined") {
    // @ts-ignore - Bootstrap is available globally
    const offcanvasInstance = new bootstrap.Offcanvas(element);
    offcanvasInstance.show();
  }
};

const showPreferencesModal = () => {
  console.log("showPreferencesModal called");
  // Try to find the element - first by ID, then by querying within the custom element
  let element = document.getElementById("preferencesModalCanvas");
  
  // If not found, try querying from the custom element
  if (!element) {
    const customElement = document.getElementById("preferencesModal");
    console.log("Custom element found:", customElement);
    if (customElement) {
      element = customElement.querySelector("#preferencesModalCanvas");
      console.log("Element from querySelector:", element);
    }
  }
  
  // @ts-ignore - Bootstrap is available globally
  if (element && typeof bootstrap !== "undefined") {
    console.log("Showing preferences modal");
    // @ts-ignore - Bootstrap is available globally
    const offcanvasInstance = bootstrap.Offcanvas.getInstance(element) || new bootstrap.Offcanvas(element);
    offcanvasInstance.show();
  } else {
    console.error("Preferences modal element not found or Bootstrap not available", {
      elementById: document.getElementById("preferencesModalCanvas"),
      customElement: document.getElementById("preferencesModal"),
      // @ts-ignore
      bootstrap: typeof bootstrap !== "undefined",
      allElements: document.querySelectorAll("[id*='preferences']")
    });
  }
};

const reservedWordsClick = () => {
  const element = document.getElementById("reservedWordsModalCanvas");
  // @ts-ignore - Bootstrap is available globally
  if (element && typeof bootstrap !== "undefined") {
    // @ts-ignore - Bootstrap is available globally
    bootstrap.Offcanvas.getOrCreateInstance(element).show();
  }
};

const colorReferenceClick = () => {
  const element = document.getElementById("colorReferenceModalCanvas");
  // @ts-ignore - Bootstrap is available globally
  if (element && typeof bootstrap !== "undefined") {
    // @ts-ignore - Bootstrap is available globally
    bootstrap.Offcanvas.getOrCreateInstance(element).show();
  }
};

const keyBindingsClick = () => {
  // @ts-ignore - Bootstrap is available globally
  bootstrap.Offcanvas.getOrCreateInstance("#keyBindingsModalCanvas").show();
};

const aboutClick = () => {
  showAboutModal();
};

const preferencesClick = () => {
  showPreferencesModal();
};

const newStoryClick = () => {
  newStory();
};

const loadStoryClick = () => {
  loadStoryZip();
};

const saveClick = () => {
  saveStory();
};

const saveAsClick = () => {
  saveStoryAs();
};

const downloadWebBundleClick = () => {
  downloadWebBundle();
};

const playStoryClick = () => {
  playStory();
};

const canDebug = isLiveLinkSupported();

const debugStoryClick = () => {
  // @ts-ignore - Bootstrap is available globally
  bootstrap.Modal.getOrCreateInstance("#debugModalCanvas").show();
};

const goToGameClick = () => {
  goToGame();
};
</script>

<nav class="navbar navbar-expand-lg bg-body-tertiary justify-content-between">
  <div class="container-fluid">
    <button type="button" class="btn p-0 border-0" title="Go to the game" aria-label="Go to the game" onclick={goToGameClick}>
      <img src="web/builder/images/aftertaste-logo.png" alt="" class="navbar-brand-img" width="32" height="32">
    </button>
    <button
      class="navbar-toggler"
      type="button"
      data-bs-toggle="collapse"
      data-bs-target="#builderNavDropdown"
      aria-controls="builderNavDropdown"
      aria-expanded="false"
      aria-label="Toggle navigation"
    >
      <span class="navbar-toggler-icon"></span>
    </button>
    <div class="collapse navbar-collapse" id="builderNavDropdown">
      <ul class="navbar-nav">
        <li class="nav-item dropdown">
          <button
            class="nav-link dropdown-toggle text-white fw-bold"
            data-bs-toggle="dropdown"
            aria-expanded="false"
          >
            Aftertaste builder
          </button>
          <ul class="dropdown-menu">
            <li>
              <button class="dropdown-item" onclick="{aboutClick}">About</button>
            </li>
            <li>
              <button class="dropdown-item" onclick="{preferencesClick}">Preferences</button>
            </li>
            <li>
              <button class="dropdown-item" onclick="{reservedWordsClick}">Reserved words</button>
            </li>
            <li>
              <button class="dropdown-item" onclick="{colorReferenceClick}">Color reference</button>
            </li>
            <li>
              <button class="dropdown-item" onclick="{keyBindingsClick}">Key bindings</button>
            </li>
          </ul>
        </li>
        <li class="nav-item dropdown">
          <button
            class="nav-link dropdown-toggle"
            data-bs-toggle="dropdown"
            aria-expanded="false"
          >
            Story
          </button>
          <ul class="dropdown-menu">
            <li>
              <button class="dropdown-item" onclick="{newStoryClick}" disabled={liveMode.isOn}>New story</button>
            </li>
            <li><hr class="dropdown-divider"></li>
            <li>
              <button class="dropdown-item" onclick="{loadStoryClick}" disabled={liveMode.isOn}>Load from .zip</button>
            </li>
            <li>
              <button class="dropdown-item" onclick="{saveClick}" disabled={!storyLoaded}>Save</button>
            </li>
            <li>
              <button class="dropdown-item" onclick="{saveAsClick}" disabled={!storyLoaded}>Save as...</button>
            </li>
            <li>
              <button class="dropdown-item" onclick="{downloadWebBundleClick}" disabled={!storyLoaded}>Download web bundle</button>
            </li>
            <li><hr class="dropdown-divider"></li>
            <li>
              <button class="dropdown-item" onclick="{playStoryClick}" disabled={!storyLoaded}>Play</button>
            </li>
            <li>
              <button
                class="dropdown-item"
                disabled={!storyLoaded || !canDebug}
                title={canDebug ? null : "This browser can debug only on a page with HTTPS, or on localhost"}
                onclick="{debugStoryClick}">Debug</button>
            </li>
          </ul>
        </li>
      </ul>
    </div>
  </div>
  <div class="me-2 d-flex align-items-center gap-3" role="group" aria-label="Unsaved changes">
    {#if storyLoaded && unsavedChanges.exist}
      <small class="text-info text-nowrap">You have unsaved changes</small>
      <button type="button" class="me-3 btn btn-sm btn-primary text-nowrap" onclick={saveClick}>Save</button>
    {/if}
  </div>
</nav>
