const { ipcMain } = require("../ipc/ipc-main");
const { mainLog, LogLevel } = require("../../brew/engine/utils/log");
const { sendToWeb } = require("./ipc-communication");
const { runPlayerAction } = require("./service-injection");
const { gameGoesOn } = require("./game-watch");

const defaultTerminalConfirmListener = () => {};
let terminalConfirmListener = defaultTerminalConfirmListener;

async function onTerminalConfirm(services, response) {
  // reset before the call, because the listener may set the next one
  const listener = terminalConfirmListener;
  terminalConfirmListener = defaultTerminalConfirmListener;
  await runPlayerAction(() => listener(services, response));
}

function setTerminalConfirmListener(listener) {
  terminalConfirmListener = listener;
}

function setTerminalInputListener(callback) {
  // from terminal view
  ipcMain.on("terminal-input", async (userInput) => {
    mainLog(LogLevel.LOWER, `terminal-input <= ${userInput}`);
    sendToWeb("terminal-print", `> ${userInput}`);
    gameGoesOn(userInput);
    await runPlayerAction(() => callback(userInput));
  });
}

exports.setTerminalInputListener = setTerminalInputListener;
exports.setTerminalConfirmListener = setTerminalConfirmListener;
exports.onTerminalConfirm = onTerminalConfirm;

