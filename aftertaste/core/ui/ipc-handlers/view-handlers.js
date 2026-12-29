const { ipcMain } = require("../../ipc/ipc-main");
const { Views } = require("../views");

function registerViewHandlers(view) {
  // from all views
  ipcMain.on("request-current-view", async (viewToSet) => {
    view.openView(Views[viewToSet]); // requested view is sent back to the sender
  });
}

exports.registerViewHandlers = registerViewHandlers;

