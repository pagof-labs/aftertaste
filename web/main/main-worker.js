import { webLog, LogLevel } from "../../aftertaste/brew/engine/utils/log.js";
import { IPCWeb } from "../../aftertaste/core/ipc/ipc-web.js";

var w;
var ipcWeb;

if (typeof Worker !== "undefined") {
  if (typeof w == "undefined") {
    w = new Worker("main-bundle.js");
    ipcWeb = new IPCWeb(w);

    let isStarted = false;
    ipcWeb.on("main-event", () => {
      isStarted = true;
    });
    w.onerror = (event) => {
      webLog(LogLevel.ERROR, "Error in the main worker:", event.message, event);
      // e.g. the bundle is missing: the worker cannot report it
      if (!isStarted) alert(`Unable to start the game engine: ${event.message ?? "the worker cannot be loaded"}`);
    };
  }
} else {
  webLog(LogLevel.ERROR, "Sorry! No Web Worker support.");
}

try {
  var isFileSaverSupported = !!new Blob();
} catch (e) {
  webLog(LogLevel.ERROR, "Sorry! No Blob support, file save will not be possible.");
}

export const mainAPI = Object.freeze({
  /////////////////////////////////////////////////////////////////////////////////////////////////
  // web to main
  //
  requestCurrentView: (view) => ipcWeb.send("request-current-view", view),

  // terminal
  keypressEnter: () => ipcWeb.send("keypress-enter"),
  terminalInput: (text) => ipcWeb.send("terminal-input", text),
  terminalConfirmResponse: (response) => ipcWeb.send("terminal-confirm-response", response),

  // whether to receive gameState and commandResult
  watchGame: (on) => ipcWeb.send("watch-game", on),
  // whether the game waits for ENTER at each page of text, and draws slowly. It is so by default
  setPauses: (on) => ipcWeb.send("set-pauses", on),
  // without a confirmation. The result is the same as that of the command
  restartGame: () => ipcWeb.send("restart-game"),

  // game / builder
  // view: the one which shows the story. For the builder, returns its entities and `story`
  loadMemoryZip: (data, view) => ipcWeb.invoke("load-memory-zip", data, view),

  // builder
  fetchEntities: (entityName) => ipcWeb.invoke("fetch-entities", entityName),
  fetchStory: () => ipcWeb.invoke("fetch-story"),
  // the name has no extension
  fetchImageFile: (name) => ipcWeb.invoke("fetch-image-file", name),
  // how many images are not SVG
  countOtherImages: () => ipcWeb.invoke("count-other-images"),
  saveStoryZip: () => ipcWeb.invoke("save-story-zip"),
  reloadReservedWords: () => ipcWeb.invoke("reload-reserved-words"),
  createNewStory: (options) => ipcWeb.invoke("create-new-story", options),
  updateStoryDescriptor: (descriptorData) => ipcWeb.invoke("update-story-descriptor", descriptorData),
  // for the operations and the response see entity-writer.js in the engine
  saveChanges: (operations) => ipcWeb.invoke("save-changes", operations),
  // the same response, with a label which says what changed, or null if there is nothing to undo or to redo
  undo: () => ipcWeb.invoke("undo"),
  redo: () => ipcWeb.invoke("redo"),

  //
  // web to main
  /////////////////////////////////////////////////////////////////////////////////////////////////

  /////////////////////////////////////////////////////////////////////////////////////////////////
  // main to web
  //

  setCurrentView: (callback) => ipcWeb.on("set-current-view", (view) => callback(view)),
  openAlert: (callback) => ipcWeb.on("open-alert", (message) => callback(message)),
  mainEvent: (callback) => ipcWeb.on("main-event", (event) => callback(event)),

  // terminal
  terminalClear: (callback) => ipcWeb.on("terminal-clear", () => callback()),
  terminalCloseInput: (callback) => ipcWeb.on("terminal-close-input", () => callback()),
  terminalOpenInput: (callback) => ipcWeb.on("terminal-open-input", (promptLabel) => callback(promptLabel)),
  terminalPressEnter: (callback) => ipcWeb.on("terminal-press-enter", () => callback()),
  terminalConfirm: (callback) => ipcWeb.on("terminal-confirm", (question) => callback(question)),
  terminalPrint: (callback) => ipcWeb.on("terminal-print", (text, classes) => callback(text, classes)),
  terminalPull: (callback) => ipcWeb.on("terminal-pull", (lines) => callback(lines)),
  // { left, center, right }, without those which are empty, or null to hide it
  terminalStatusLine: (callback) => ipcWeb.on("terminal-status-line", (statusLine) => callback(statusLine)),
  // the style of the story which is played, or null at its end: see story-style.js
  storyStyle: (callback) => ipcWeb.on("story-style", (style) => callback(style)),
  showPicture: (callback) => ipcWeb.on("show-picture", (imageURL) => callback(imageURL)),
  hidePicture: (callback) => ipcWeb.on("hide-picture", () => callback()),
  clearPictureCanvas: (callback) => ipcWeb.on("clear-picture-canvas", () => callback()),
  showPictureCanvas: (callback) => ipcWeb.on("show-picture-canvas", () => callback()),
  putPictureCanvasPixels: (callback) => ipcWeb.on("put-picture-canvas-pixels", (pixels) => callback(pixels)),
  // { waitsFor: "prompt" | "enter" | null, turns, chance, entities: { [type]: rows } }, only while the game is watched
  gameState: (callback) => ipcWeb.on("game-state", (state) => callback(state)),
  // { text, success, builtIn, answer, feedback, transition, finale }, before the game waits again. builtIn is the canonical name of a
  // command such as "save", or null. answer is what was printed, and feedback the part of it which the author wrote.
  // transition and finale are the names of those which were shown, or null
  commandResult: (callback) => ipcWeb.on("command-result", (result) => callback(result)),
  loadSavedGame: (callback) => ipcWeb.on("load-saved-game", (promptText) => callback(promptText)),
  // { title, version, author, artifactId } of the story which was opened, before its intro
  startTranscript: (callback) => ipcWeb.on("start-transcript", (story) => callback(story)),
  // must return whether it was saved
  saveTranscript: (callback) => ipcWeb.on("save-transcript", () => callback()),
  saveGame: (callback) => ipcWeb.on("save-game", (storyName, contents) => callback(storyName, contents)),

  // builder

  //
  // main to web
  /////////////////////////////////////////////////////////////////////////////////////////////////
});
