const adbLoader = require("../archiving/loader/adb-loaders/adb-loader");
const reservedWords = require("../archiving/loader/reserved-words");
const storyFiles = require("../archiving/story-files");
const { openView, closeView, viewStart } = require("../../../core/ui/view");
const { Views } = require("../../../core/ui/views");
const { adbClearAll } = require("../adb/aftertaste-adb");
const knowledge = require("../processing/parsing/knowledge");
const story = require("./story");

class Game {
  async init() {
    await reservedWords.init();
  }

  clear() {
    adbClearAll();
    storyFiles.clear();
  }

  /**
   * Opens a story. If it cannot be loaded, the one which was open stays as it was
   * @param {StorySaveInfo} saveInfo
   * @param {{ json: string, zip: ArrayBuffer, rootFolder: string }} files - See story-files.js
   * @param {string} [view] - The view which shows it
   */
  async load(saveInfo, files, view = Views.terminal) {
    // nothing is asynchronous between these two, so the story changes all at once
    adbLoader.load(saveInfo);
    storyFiles.set(files);
    await openView(view);
    viewStart();
  }

  async close() {
    await closeView();
  }

  async restart() {
    adbLoader.reset();
    story.clearStats();
    knowledge.clear();
    if (story.introId) {
      // it is not shown again, but the player has read it
      for (const text of story.intro) knowledge.read(text);
      story.getMainCharacter().remember(story.introId);
    }
  }
}

module.exports = new Game();
