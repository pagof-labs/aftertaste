const { ipcMain } = require("../ipc/ipc-main");

function sendToWeb(message, ...args) {
  ipcMain.send(message, ...args);
}

async function invokeWeb(message, ...args) {
  return await ipcMain.invoke(message, ...args);
}

exports.sendToWeb = sendToWeb;
exports.invokeWeb = invokeWeb;

