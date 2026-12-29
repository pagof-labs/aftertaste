// The side of the game in the live mode: sends its state to the builder, and runs the commands of the script
import { webLog, LogLevel } from "../../aftertaste/brew/engine/utils/log.js";
import { mainAPI } from "../main/main-worker.js";
import { getBuilderTab, isLiveLinkSupported, openLiveLink, showTab } from "../common/live-link.js";

let link = null;
let builderTab = "";
let isScriptCommand = false;

/** Whether a command of the script is being executed: nobody is there to answer a confirmation */
export const isRunningScript = () => isScriptCommand;

function end() {
  link = null;
  isScriptCommand = false;
  mainAPI.watchGame(false);
  mainAPI.setPauses(true);
  $("#live").hide();
}

/** Ends the live mode. The game goes on as a normal one */
export function exitLive() {
  if (!link) return;
  link.close();
  end();
}

/** What the builder says about its script */
function showScript({ next, canStart, isRunning }) {
  $("#live-next-command").text(next);
  $("#live-next").prop("disabled", !canStart);
  const label = isRunning ? "Pause" : "Run all";
  $("#live-run")
    .attr({ title: label, "aria-label": label })
    .prop("disabled", !isRunning && !canStart)
    .data("request", isRunning ? "pause" : "run")
    .find("i")
    .attr("class", `bi ${isRunning ? "bi-pause-fill" : "bi-caret-right-fill"}`);
}

/**
 * Connects the game to the builder which opened it
 * @param {string} key - Of the session
 * @param {(text: string) => boolean} typeCommand - Does what the player would do. Returns false if the prompt is closed
 */
export async function startLive(key, typeCommand) {
  if (!isLiveLinkSupported()) return mainAPI.setPauses(true);
  const onMessage = ({ type, text, script }) => {
    if (type === "script") showScript(script);
    else if (type === "restart") mainAPI.restartGame();
    else if (type === "command") {
      isScriptCommand = true;
      if (typeCommand(text)) return;
      isScriptCommand = false;
      link.send({ type: "refused" });
    }
  };
  try {
    link = await openLiveLink({ key, role: "game", onMessage, onClosed: end });
  } catch (error) {
    webLog(LogLevel.ERROR, "Failed to connect to the builder:", error);
    mainAPI.setPauses(true);
    return;
  }
  builderTab = getBuilderTab(key);
  showScript({ next: "", canStart: false, isRunning: false });
  $("#live").show();
  mainAPI.watchGame(true);
}

mainAPI.gameState((state) => {
  // the command is done, with what follows it
  if (state.waitsFor) isScriptCommand = false;
  link?.send({ type: "state", ...state });
});

mainAPI.commandResult((result) => link?.send({ type: "result", ...result, isScript: isScriptCommand }));

$(() => {
  const onClick = (id, action) =>
    $(id).on("click", () => {
      action();
      $("#terminal-prompt-input").trigger("focus");
    });
  onClick("#live-exit", exitLive);
  onClick("#live-builder", () => link && showTab(builderTab));
  onClick("#live-next", () => link?.send({ type: "next" }));
  onClick("#live-run", () => link?.send({ type: $("#live-run").data("request") }));
  onClick("#live-restart", () => link?.send({ type: "restart" }));
  // the terminal listens to ENTER on the whole window
  $("#live").on("keydown", (event) => event.stopPropagation());
});
