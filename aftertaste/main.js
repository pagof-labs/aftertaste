const brewServices = require("./brew/brew-services");
const { mainLog, LogLevel, setLogLevel } = require("./brew/engine/utils/log.js");
const { controller } = require("./core/ui");
const { sendToWeb } = require("./core/ui/controller.js");

setLogLevel(LogLevel.LOW);
mainLog(LogLevel.LOWER, "main worker starting at " + new Date().toISOString());

class Main {
  static async startup() {
    // init game
    await brewServices.game.init();

    // init IPC
    controller.initIPC(brewServices);

    // open start view
    sendToWeb("main-event", "start");

    mainLog(LogLevel.LOWER, "main worker started at " + new Date().toISOString());
  }
}

Main.startup().catch((error) => {
  mainLog(LogLevel.ERROR, "main worker not started:", error);
  sendToWeb("open-alert", `Unable to start the game engine: ${error.message}`);
});
