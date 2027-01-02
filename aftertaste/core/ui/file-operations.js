const { i18n } = require("../i18n");
const { invokeWeb, sendToWeb } = require("./ipc-communication");

async function handleFileOpen(callback) {
  callback(await invokeWeb("load-saved-game", i18n.__("press_enter_to", i18n.__("choose_file"))));
}

async function saveLocally(storyName, contents, callback) {
  // the rest of the line can follow: its errors must reach the caller
  await callback(await invokeWeb("save-game", storyName, contents));
}

/** The page has the transcript, because it receives all that is printed. It starts from here */
function startTranscript({ title, version, author, refId }) {
  sendToWeb("start-transcript", { title, version, author: i18n.__("by_author", author), artifactId: refId.artifactId });
}

async function saveTranscript(callback) {
  await callback(await invokeWeb("save-transcript"));
}

exports.handleFileOpen = handleFileOpen;
exports.saveLocally = saveLocally;
exports.startTranscript = startTranscript;
exports.saveTranscript = saveTranscript;
