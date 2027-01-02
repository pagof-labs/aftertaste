import { webLog, setLogLevel, LogLevel } from "../../aftertaste/brew/engine/utils/log.js";
import { Views } from "../../aftertaste/core/ui/views.js";
import { mainAPI } from "../main/main-worker.js";
import { dataMap } from "./core/db/data-map.svelte.js";
import { saveEntity } from "./core/entities/entity-utils.js";
import { unsavedChanges } from "./core/unsaved-changes.svelte.js";
import { liveMode } from "./core/live-mode.svelte.js";
import { toast } from "./core/toast.svelte.js";
import { installUndoShortcuts } from "./core/undo-shortcuts.js";
import { storyFile } from "./core/story-file.svelte.js";
import { ownThemes } from "./core/own-themes.svelte.js";
import { createWebBundle } from "./core/web-package.js";
import { builderPreferencesInitService } from "./core/builder-preferences-init-service.js";
import {
  RESERVED_WORDS_URL,
  ENGINE_WORDS,
  CLOSED_SECTIONS,
} from "../../aftertaste/brew/engine/archiving/loader/engine-words.js";
import * as preferences from "../common/preferences.js";
import { chooseFile, download, isAllowed, saveToFile, writeFile } from "../common/file-save.js";
import { GAME_TAB, getBuilderTab } from "../common/live-link.js";
import { putStory } from "../common/play-transfer.js";
// Registers the custom elements
import "./web-components/src/main.js";

//////////////////////////////////////////////////////////////////////////////////////////////////////////////
// App startup
//

webLog(LogLevel.LOWER, "builder started at " + new Date().toISOString());
setLogLevel(LogLevel.LOW);

// the builder can be opened in the tab of a game, which keeps its name: "Play" would replace the builder
if (window.name === GAME_TAB) window.name = "";

// Initialize builder preferences with default values
builderPreferencesInitService.init();
installUndoShortcuts();

/** Shows a story which was just opened: the rows of its entities by type, and `story` */
function showStory(data) {
  // no transition, to hide the editor at once (the navbar stays visible)
  $("#builderEditor").css({ transition: "none", opacity: "0" });
  // the edit modal is closed, but it still has an entity of the previous story
  $("#entityEditModal").set("type", undefined);
  $("#entityEditModal").set("entity", null);

  dataMap.load(data);
  unsavedChanges.reset();

  // fade in, with the transition of the CSS
  $("#builderEditor").css("transition", "");
  requestAnimationFrame(() => {
    $("#builderEditor").css("opacity", "1");
  });
}

const DISCARD_QUESTION =
  "The open story has changes which are not saved in a .zip file, and they will be lost. Do you want to continue?";

const canDiscardChanges = () => !unsavedChanges.exist || confirm(DISCARD_QUESTION);

// the user has already confirmed to leave the page: the browser must not ask it again
let leaveConfirmed = false;

window.addEventListener("beforeunload", (event) => {
  if (leaveConfirmed) {
    // the page can be shown again with the back button
    leaveConfirmed = false;
    return;
  }
  if (unsavedChanges.exist) event.preventDefault();
});

mainAPI.mainEvent((event) => {
  if (event === "start") mainAPI.requestCurrentView(Views.builder);
});

mainAPI.setCurrentView((view) => {
  $("#viewport .view").not(`#${view}`).hide();
  $(`#${view}`).show();
});

mainAPI.openAlert((message) => {
  alert(message);
});

/////////////////////////////////////////////////////////////////////////////////////////////////////////
// jQuery add-on for setting objects / functions as custom element props
//
$.prototype.set = function (prop, value) {
  this.get(0)[prop] = value;
};

$(() => {
  /////////////////////////////////////////////////////////////////////////////
  // BuilderEditor
  //

  // entity editors

  const editEntity = (name, type, entity) => {
    $("#entityEditModal").set("type", type);
    $("#entityEditModal").set("entity", entity);
    const editModalCanvas = new bootstrap.Offcanvas("#editModalCanvas");
    editModalCanvas.show();
  };
  $("#builderEditor").set("edit", editEntity);
  $("#storyModal").set("edit", editEntity);

  /////////////////////////////////////////////////////////////////////////////
  // ReservedWordsModal
  //

  async function fetchReservedWords() {
    const response = await fetch(RESERVED_WORDS_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return await response.text();
  }

  $("#reservedWordsModal").set("engineWords", { words: ENGINE_WORDS, closedSections: CLOSED_SECTIONS });
  $("#reservedWordsModal").set("load", fetchReservedWords);

  $("#reservedWordsModal").set("save", async (contents) => {
    try {
      await saveToFile("reserved.json", ".json", contents);
    } catch (error) {
      // the user closed the file picker
      if (error.name === "AbortError") return { status: "cancelled" };
      throw error;
    }
    // the page cannot know where the file was saved
    if ((await fetchReservedWords()) !== contents) return { status: "elsewhere" };

    await mainAPI.reloadReservedWords();
    return { status: "saved" };
  });

  /////////////////////////////////////////////////////////////////////////////
  // BuilderNavbar
  //

  /////////////////////////////////////////////////////////////////////////////

  /** Loads a zip (an ArrayBuffer), with its file if it has one. If it fails, the story which was open is shown again as it was */
  async function loadStory(zip, { name = null, handle = null } = {}) {
    if (liveMode.isOn) throw new Error("the builder is showing a game");
    const wasStoryLoaded = $("#builderNavbar").get(0).storyLoaded;
    $("#builderNavbar").set("storyLoaded", false);
    $("#builderEditor").set("loading", true);
    try {
      showStory(await mainAPI.loadMemoryZip(zip, Views.builder));
      Object.assign(storyFile, { name, handle });
      $("#builderNavbar").set("storyLoaded", true);
    } catch (error) {
      $("#builderNavbar").set("storyLoaded", wasStoryLoaded);
      throw error;
    } finally {
      $("#builderEditor").set("loading", false);
    }
  }

  // Initialize navbar with story loaded state
  $("#builderNavbar").set("storyLoaded", false);
  
  $("#builderNavbar").set("loadStoryZip", async () => {
    try {
      const { file, handle } = await chooseFile(".zip");
      const zip = await file.arrayBuffer();
      if (!canDiscardChanges()) return;
      await loadStory(zip, { name: file.name, handle });
      toast.show("folder-check", `Story loaded from ${file.name}`);
    } catch (error) {
      // the user closed the file picker
      if (error.name === "AbortError") return;
      webLog(LogLevel.ERROR, "Failed to load the story:", error);
      alert(`Unable to load the story: ${error.message}`);
    }
  });

  /////////////////////////////////////////////////////////////////////////////

  /** The name of the zip of a story which has no file yet */
  const getDefaultFileName = () => `${dataMap.get("story")?.descriptor?.refId?.artifactId || "story"}.zip`;

  /** Saves the story in its file, or in a new one if it has none, or if the user does not allow to write in it */
  async function saveStory({ isNewFile = false } = {}) {
    try {
      const { handle: oldHandle } = storyFile;
      // first of all: the browser asks the user only just after a click
      const canOverwrite = !isNewFile && oldHandle && (await isAllowed(oldHandle, "readwrite"));
      const { version } = unsavedChanges;
      const zip = await mainAPI.saveStoryZip();
      if (canOverwrite) {
        await writeFile(oldHandle, zip);
        unsavedChanges.markSaved(version);
        toast.show("check-circle", `Story saved in ${oldHandle.name}`);
        return;
      }
      const zipBlob = new Blob([zip], { type: "application/zip" });
      const fileName = getDefaultFileName();
      const handle = await saveToFile(fileName, ".zip", zipBlob, false); // already a zip blob
      Object.assign(storyFile, { name: handle?.name ?? fileName, handle });
      unsavedChanges.markSaved(version);
      if (handle) toast.show("check-circle", `Story saved in ${handle.name}`);
      else toast.show("download", `Story downloaded as ${fileName}`);
    } catch (error) {
      // the user closed the file picker
      if (error.name === "AbortError") return;
      webLog(LogLevel.ERROR, "Failed to save the story:", error);
      alert(`Unable to save the story: ${error.message}`);
    }
  }

  $("#builderNavbar").set("saveStory", () => saveStory());
  $("#builderEditor").set("saveStory", () => saveStory());
  $("#builderNavbar").set("saveStoryAs", () => saveStory({ isNewFile: true }));

  /////////////////////////////////////////////////////////////////////////////

  // The story is the open one, with the changes which are not saved in its file: they stay unsaved
  async function downloadWebBundle() {
    try {
      const storyName = (storyFile.name ?? getDefaultFileName()).replace(/\.zip$/i, "");
      const fileName = `${storyName}-bundle.zip`;
      download(fileName, await createWebBundle(await mainAPI.saveStoryZip()));
      toast.show("download", `Web bundle downloaded as ${fileName}`);
    } catch (error) {
      webLog(LogLevel.ERROR, "Failed to create the web bundle:", error);
      alert(`Unable to create the web bundle: ${error.message}`);
    }
  }

  $("#builderNavbar").set("downloadWebBundle", downloadWebBundle);
  $("#builderEditor").set("downloadWebBundle", downloadWebBundle);

  /////////////////////////////////////////////////////////////////////////////

  $("#builderNavbar").set("newStory", async () => {
    try {
      if (!canDiscardChanges()) return;
      const style = { font: preferences.get("builder.game-font"), ...ownThemes.toStyle(preferences.get("builder.game-theme")) };
      await loadStory(await mainAPI.createNewStory({ chanceMax: preferences.get("builder.chance-max"), style }));
    } catch (error) {
      webLog(LogLevel.ERROR, "Failed to create new story:", error);
      alert(`Failed to create new story: ${error.message}`);
    }
  });

  /////////////////////////////////////////////////////////////////////////////

  /**
   * Opens the game in its tab, which is always the same one if it is still open, with the key of the story as a URL
   * parameter: "play" or "debug"
   */
  function openGame(parameter, key) {
    const gameUrl = new URL("index.html", window.location.href);
    gameUrl.searchParams.set(parameter, key);
    const gameWindow = window.open(gameUrl.toString(), GAME_TAB);
    // not all the browsers show a tab which was already open
    gameWindow?.focus();
    return gameWindow;
  }

  async function playStory() {
    try {
      openGame("play", await putStory(await mainAPI.saveStoryZip()));
    } catch (error) {
      webLog(LogLevel.ERROR, "Failed to play story:", error);
      alert(`Failed to load story for playing: ${error.message}`);
    }
  }

  $("#builderNavbar").set("playStory", playStory);
  $("#builderEditor").set("playStory", playStory);

  /////////////////////////////////////////////////////////////////////////////

  // The modal shows the errors
  $("#debugModal").set("debug", async (script) => {
    const key = await putStory(await mainAPI.saveStoryZip());
    await liveMode.connect(key, script);
    window.name = getBuilderTab(key); // the game has a button which comes back here
    if (openGame("debug", key)) return;
    liveMode.exit();
    throw new Error("The browser blocked the tab of the game: allow the pop-ups of this page, and try again");
  });

  /////////////////////////////////////////////////////////////////////////////

  $("#builderNavbar").set("goToGame", () => {
    if (!confirm(unsavedChanges.exist ? DISCARD_QUESTION : "Do you want to leave the builder and go to the game?")) return;
    leaveConfirmed = true;
    window.location.href = "index.html";
  });
});
