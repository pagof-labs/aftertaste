const { mainLog, LogLevel } = require("../../brew/engine/utils/log");
const { IPC } = require("./ipc");
const { Message } = require("./message");

class IPCMain extends IPC {
  constructor() {
    super(mainLog);
    addEventListener("message", (event) => {
      const message = this.receiveMessage(event);
      mainLog(LogLevel.LOWER, "Received", message);
      this.handle(message);
    });
  }
}

exports.ipcMain = new IPCMain();
