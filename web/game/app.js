import { webLog, setLogLevel, LogLevel } from "../../aftertaste/brew/engine/utils/log.js";
import { Views } from "../../aftertaste/core/ui/views.js";
import { mainAPI } from "../main/main-worker.js";
import { checkExtension, saveToFile } from "../common/file-save.js";
import { takeStory } from "../common/play-transfer.js";
import { toCssVariables } from "../common/game-style.js";
import { CommandHistory } from "./command-history.js";
import { Transcript } from "./transcript.js";
import { exitLive, isRunningScript, startLive } from "./live.js";
import { homepage, version } from "../../package.json";

webLog(LogLevel.LOWER, "game started at " + new Date().toISOString());
setLogLevel(LogLevel.LOW);

// Store playKey from URL params early, before main worker initializes
// "debug" is a "play" which stays connected to the builder
const urlParams = new URLSearchParams(window.location.search);
const debugKeyFromUrl = urlParams.get("debug");
const playKeyFromUrl = debugKeyFromUrl ?? urlParams.get("play");
if (playKeyFromUrl) {
  webLog(LogLevel.LOWER, `Found play parameter in URL: ${playKeyFromUrl}`);
}

window.addEventListener("DOMContentLoaded", () => {
  // NOP
});

function openView(viewId) {
  $("#viewport .view").not(`#${viewId}`).hide();
  $(`#${viewId}`).show();
}

function terminalScrollToBottom() {
  let d = $("#terminal-history");
  d.scrollTop(d.prop("scrollHeight"));
}

function terminalHistoryAppend(text, classes) {
  let d = $("#terminal-history");
  let p = $("<p></p>").text(text);
  if (classes) {
    p.addClass(classes.join(" "));
  }
  d.append(p);
  terminalScrollToBottom();
}

function terminalHistoryPull(lines) {
  let d = $("#terminal-history");
  for (let i = 0; i < lines; i++) d.find("p:last").remove();
  d.scrollTop(d.prop("scrollHeight"));
}

/////////////////////////////////////////////////////////////////////////////////////////////////////////

const defaultEnterListener = () => {};
let enterListener = defaultEnterListener;
function onKeypressEnter() {
  const res = enterListener();
  if (res !== false) {
    enterListener = defaultEnterListener;
  }
}
function setEnterListener(listener) {
  if (listener !== undefined) {
    enterListener = listener;
  } else {
    enterListener = defaultEnterListener;
  }
}
const KEYCODE_ENTER = 13;
$(window).on("keydown", (gfg) => {
  if (gfg.keyCode == KEYCODE_ENTER) {
    onKeypressEnter();
  }
});

/////////////////////////////////////////////////////////////////////////////////////////////////////////

/** Receives the chosen file, which can be of any type */
const uploadFileCompleteDefault = () => {
  webLog("file upload complete (default handler)");
};

const uploadFileCancelDefault = (e) => {
  webLog("file upload cancel (default handler)", e);
};

var uploadFileComplete = uploadFileCompleteDefault;
var uploadFileCancel = uploadFileCancelDefault;

// No filter on the type: see chooseFile in file-save.js
const createUploadFile = () => {
  $("#uploadFile").remove();
  $("#uploadForm").append(
    $("<input>")
      .attr({
        id: "uploadFile",
        type: "file",
      })
      .css("display", "none")
  );
};

// Only in a game packaged with its story, by scripts/package-game.js
const packagedStory = $("#playStoryButton").data("story");

async function playPackagedStory() {
  const button = $("#playStoryButton").prop("disabled", true);
  try {
    const response = await fetch(packagedStory, { cache: "no-cache" }); // it can be replaced by a new version
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    await mainAPI.loadMemoryZip(await response.arrayBuffer(), Views.terminal);
  } catch (error) {
    webLog(LogLevel.ERROR, "Failed to load the packaged story:", error);
    mainAPI.requestCurrentView(Views.start); // to try again
    alert(`Unable to load the story: ${error.message}`);
  } finally {
    button.prop("disabled", false);
  }
}

$(() => {
  $("#versionNumber").text(`v${version}`);
  $("#githubLink").attr("href", `${homepage}/tree/${version}`);

  $("#playStoryButton").on("click", playPackagedStory);

  $("#uploadPlayButton").on("click", () => {
    createUploadFile();
    uploadFileComplete = async (file) => {
      try {
        checkExtension(file, ".zip");
        await mainAPI.loadMemoryZip(await file.arrayBuffer(), Views.terminal);
      } catch (error) {
        webLog(LogLevel.ERROR, "Failed to load the story:", error);
        alert(`Unable to load the story: ${error.message}`);
      }
    };
    $("#uploadFile").trigger("click");
  });

  $("#saveTranscriptButton").on("click", async () => {
    try {
      await transcript.save();
    } catch (error) {
      if (error.name === "AbortError") return;
      webLog(LogLevel.ERROR, "Failed to save the transcript:", error);
      alert(`Unable to save the transcript: ${error.message}`);
    }
  });

  $("#openBuilderButton").on("click", () => {
    window.open("builder.html", "_blank");
  });

  $(document).on("change", "#uploadFile", (evt) => {
    console.info("[Event] file chooser (play)");
    const [file] = evt.target.files;
    const complete = uploadFileComplete;
    uploadFileComplete = uploadFileCompleteDefault;
    complete(file);
  });

  $(document).on("cancel", "#uploadFile", (evt) => {
    uploadFileCancel(evt);
    uploadFileCancel = uploadFileCancelDefault;
  });
});

// Browsers open a file chooser only shortly after a key or a click, and otherwise ignore the request silently:
// if it is too late, ask for a new one instead of waiting forever.
function openFileChooser(promptText) {
  const open = () => $("#uploadFile").trigger("click");
  if (navigator.userActivation?.isActive) {
    open();
    return;
  }
  terminalHistoryAppend(promptText, ["text-light"]);
  const prompt = $("#terminal-history p:last");
  // the whole page is clickable, not only the terminal
  const answer = () => {
    $(document).off("click", answer);
    setEnterListener();
    prompt.remove();
    open();
  };
  setEnterListener(answer);
  $(document).on("click", answer);
}

mainAPI.loadSavedGame(async (promptText) => {
  createUploadFile();
  return new Promise((resolve) => {
    uploadFileComplete = async (file) => {
      try {
        checkExtension(file, ".save");
        resolve(await file.text());
      } catch (error) {
        webLog(LogLevel.ERROR, "Failed to load the saved game:", error);
        alert(`Unable to load the saved game: ${error.message}`);
        resolve(null);
      }
    };
    uploadFileCancel = (e) => {
      resolve(null);
    };
    openFileChooser(promptText);
  });
});

mainAPI.saveGame(async (storyName, contents) => {
  return new Promise(async (resolve) => {
    try {
      await saveToFile(`${storyName}-game.save`, ".save", contents);
      resolve(true);
    } catch (e) {
      if (e.name !== "AbortError") webLog(LogLevel.ERROR, "Failed to save the game:", e);
      resolve(false);
    }
  });
});

const transcript = new Transcript();

mainAPI.startTranscript((story) => transcript.start(story));

mainAPI.saveTranscript(async () => {
  try {
    await transcript.save();
    return true;
  } catch (error) {
    if (error.name !== "AbortError") webLog(LogLevel.ERROR, "Failed to save the transcript:", error);
    return false;
  }
});

mainAPI.mainEvent(async (event) => {
  if (event !== "start") return;
  if (packagedStory) return playPackagedStory();
  mainAPI.requestCurrentView(Views.start);

  // the story passed by the builder
  if (playKeyFromUrl) {
    try {
      const zip = await takeStory(Number(playKeyFromUrl));

      // Remove the query parameter from URL, because the story can be taken only once
      const url = new URL(window.location.href);
      url.searchParams.delete("play");
      url.searchParams.delete("debug");
      window.history.replaceState({}, "", url.toString());

      if (!zip) throw new Error("open it again from the builder");
      // before loading, which also starts the intro. The live mode gives them back at its end
      if (debugKeyFromUrl) mainAPI.setPauses(false);
      await mainAPI.loadMemoryZip(zip, Views.terminal);
      if (debugKeyFromUrl) await startLive(debugKeyFromUrl, typeCommand);
    } catch (error) {
      webLog(LogLevel.ERROR, "Failed to load the story of the builder:", error);
      mainAPI.setPauses(true);
      alert(`Failed to load story: ${error.message}`);
    }
  }
});

mainAPI.terminalClear(() => {
  $("#terminal-history").html("");
});

mainAPI.terminalCloseInput(() => {
  setEnterListener();
  $("#terminal-prompt-input").val("");
  $("#terminal-prompt").hide();
});

mainAPI.terminalOpenInput((promptLabel) => {
  $("#terminal-prompt-cta").text(promptLabel.trim());
  setEnterListener(() => {
    let d = $("#terminal-prompt-input");
    let input = d.val().trim();
    if (!input) {
      d.val(input);
      return false;
    }
    d.trigger("blur");
    commandHistory.add(input);
    mainAPI.terminalInput(input);
  });
  $("#terminal-prompt-input").val("");
  $("#terminal-prompt").show();
  $("#terminal-prompt-input").trigger("focus");
});

const commandHistory = new CommandHistory();
const HISTORY_STEPS = { ArrowUp: -1, ArrowDown: 1 };

$(() => {
  $("#terminal-prompt-input").on("keydown", (event) => {
    const step = HISTORY_STEPS[event.key];
    // while Japanese is being typed, the arrows choose the kanji
    if (!step || event.originalEvent.isComposing) return;
    if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault(); // it would move the cursor to the start
    const text = commandHistory.move(step, event.target.value);
    if (text === null) return;
    event.target.value = text;
    event.target.setSelectionRange(text.length, text.length);
  });
});

/** Types a command as the player does. Returns false if the prompt is closed */
function typeCommand(text) {
  if (!$("#terminal-prompt").is(":visible")) return false;
  $("#terminal-prompt-input").val(text);
  onKeypressEnter();
  return true;
}

mainAPI.terminalPressEnter(() => {
  setEnterListener(() => {
    mainAPI.keypressEnter();
  });
});

mainAPI.terminalConfirm((question) => {
  let answer = isRunningScript() || confirm(question);
  mainAPI.terminalConfirmResponse(answer);
});

mainAPI.terminalPrint((text, classes) => {
  terminalHistoryAppend(text, classes);
  transcript.print(text);
});

mainAPI.terminalPull((lines) => {
  terminalHistoryPull(lines);
  transcript.pull(lines);
});

mainAPI.setCurrentView((view) => {
  openView(view);
  // the game is over
  if (view === Views.start) {
    exitLive();
    commandHistory.clear();
    $("#saveTranscriptButton").toggle(!transcript.isEmpty);
  }
});

mainAPI.openAlert((message) => {
  alert(message);
});

mainAPI.terminalStatusLine((statusLine) => {
  for (const element of $("#terminal-status-line span").get()) {
    const text = statusLine?.[element.dataset.part] ?? "";
    if (element.textContent === text) continue; // otherwise the screen readers would read it again
    // the whole text, because a long one is cut
    $(element).text(text).attr("title", text);
  }
  const terminal = $("#terminal");
  if (terminal.hasClass("has-status-line") === Boolean(statusLine)) return;
  terminal.toggleClass("has-status-line", Boolean(statusLine));
  terminalScrollToBottom();
});

mainAPI.storyStyle((style) => {
  // without them, the page has its own ones, or those of the packaged story
  for (const [name, value] of Object.entries(toCssVariables(style))) {
    if (style) document.body.style.setProperty(name, value);
    else document.body.style.removeProperty(name);
  }
});

/** Shows the canvas or the image, one at a time */
function openPicture(id) {
  $("#picture").show().children().hide();
  $(`#${id}`).show();
  $("#terminal-history").addClass("picture-padding");
  terminalScrollToBottom();
}

// As an image, where the scripts of an SVG do not run
mainAPI.showPicture((imageURL) => {
  const image = $("#picture-image").removeClass("is-enlarged");
  image.off("load").on("load", ({ target }) => {
    // with hard pixels, because the small ones are often drawn pixel by pixel. An SVG has no pixels of its own
    const isSmall = target.naturalWidth < target.clientWidth && target.naturalHeight < target.clientHeight;
    image.toggleClass("is-enlarged", isSmall && !imageURL.startsWith("data:image/svg"));
  });
  image.attr("src", imageURL);
  openPicture("picture-image");
});

mainAPI.hidePicture(() => {
  $("#picture").hide().children().hide();
  $("#picture-image").removeAttr("src");
  $("#terminal-history").removeClass("picture-padding");
  terminalScrollToBottom();
});

let pictureCanvas;
let pictureCanvasCtx;
function initPictureCanvas() {
  if (!pictureCanvas) {
    pictureCanvas = document.getElementById("picture-canvas");
    pictureCanvasCtx = pictureCanvas.getContext("2d");
  }
}

mainAPI.clearPictureCanvas(() => {
  initPictureCanvas();
  pictureCanvasCtx.save();
  pictureCanvasCtx.setTransform(1, 0, 0, 1, 0, 0);
  pictureCanvasCtx.clearRect(0, 0, pictureCanvas.width, pictureCanvas.height);
  pictureCanvasCtx.restore();
});

mainAPI.showPictureCanvas(() => {
  openPicture("picture-canvas");
});

mainAPI.putPictureCanvasPixels((pixels) => {
  initPictureCanvas();
  for (const [x, y, color] of pixels) {
    pictureCanvasCtx.fillStyle = color;
    pictureCanvasCtx.fillRect(x, y, 1, 1);
  }
});
