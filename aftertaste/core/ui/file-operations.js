const { i18n } = require("../i18n");
const { invokeWeb } = require("./ipc-communication");

async function handleFileOpen(callback) {
  callback(await invokeWeb("load-saved-game", i18n.__("press_enter_to", i18n.__("choose_file"))));
}

async function saveLocally(storyName, contents, callback) {
  // the rest of the line can follow: its errors must reach the caller
  await callback(await invokeWeb("save-game", storyName, contents));
}

exports.handleFileOpen = handleFileOpen;
exports.saveLocally = saveLocally;
