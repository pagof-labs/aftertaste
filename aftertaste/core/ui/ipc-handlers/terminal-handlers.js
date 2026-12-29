const { ipcMain } = require("../../ipc/ipc-main");
const { mainLog, LogLevel } = require("../../../brew/engine/utils/log");
const { onKeypressEnter } = require("../view-management");
const { onTerminalConfirm } = require("../terminal-listeners");
const { injectServices, runPlayerAction } = require("../service-injection");
const { watchGame, gameGoesOn, commandIsBuiltIn, isWaiting, setPauses } = require("../game-watch");

function registerTerminalHandlers() {
  // from terminal view
  ipcMain.on("keypress-enter", async () => {
    mainLog(LogLevel.LOWER, `keypress-enter <=`);
    gameGoesOn();
    await onKeypressEnter();
  });

  // from terminal view
  ipcMain.on("terminal-confirm-response", async (response) => {
    mainLog(LogLevel.LOWER, `terminal-confirm-response <= ${response}`);
    await injectServices(async (services) => {
      await onTerminalConfirm(services, response);
    });
  });

  // from terminal view
  ipcMain.on("watch-game", watchGame);

  // from terminal view
  ipcMain.on("set-pauses", setPauses);

  // from terminal view: as the command, but also at the end of a finale, and without a confirmation
  ipcMain.on("restart-game", async () => {
    if (!isWaiting()) return;
    gameGoesOn("restart");
    commandIsBuiltIn("restart");
    await runPlayerAction(() => injectServices((services) => services.terminal.restartStory(services)));
  });
}

exports.registerTerminalHandlers = registerTerminalHandlers;

