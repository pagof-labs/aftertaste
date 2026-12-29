const { webLog, LogLevel } = require("../../brew/engine/utils/log");
const { IPC } = require("./ipc");

exports.IPCWeb = class extends IPC {
  constructor(other) {
    super(webLog);
    this.other = other;
    other.onmessage = (event) => {
      const message = this.receiveMessage(event);
      webLog(LogLevel.LOWER, "Received", message);
      this.handle(message);
    };
  }
};
