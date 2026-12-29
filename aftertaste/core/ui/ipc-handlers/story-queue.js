const { ipcMain } = require("../../ipc/ipc-main");

let last = Promise.resolve();

/**
 * Registers the handler of an `invoke` which reads or changes the open story. These handlers run one at a time, in the
 * order of the calls: none of them can see, or lose, half of what another one does
 */
exports.onStory = (channel, handler) => {
  ipcMain.on(channel, (...args) => {
    const result = last.then(() => handler(...args));
    last = result.catch(() => {});
    return result;
  });
};
