const { i18n } = require("../core/i18n");
const game = require("./engine/game/game");
const story = require("./engine/game/story");
const terminal = require("./ui/terminal");
const SaveGame = require("./engine/game/savegames/save-game");
const { ExecutionResults } = require("./engine/processing/execution/base/executor");
const { mainLog, LogLevel } = require("./engine/utils/log");

class BrewServices {
  get game() {
    return game;
  }

  get terminal() {
    return terminal;
  }

  async saveGame() {
    await terminal.saveLocally(SaveGame.saveFileContents(), async (result) => {
      mainLog("after saveLocally", result);
      if (!result) {
        await terminal.consumeResults(ExecutionResults.from({ feedback: i18n.__("save_aborted") }));
      } else {
        await terminal.consumeResults(
          ExecutionResults.from({
            success: true,
            feedback: i18n.__("game_saved"),
          })
        );
      }
    });
  }

  async saveTranscript() {
    await terminal.saveTranscript(async (isSaved) => {
      const feedback = i18n.__(isSaved ? "transcript_saved" : "transcript_aborted");
      await terminal.consumeResults(ExecutionResults.from({ success: Boolean(isSaved), feedback }));
    });
  }

  async loadSavedGame() {
    try {
      await terminal.chooseOpenFile(async (results) => {
        // Handle both string and array formats for backward compatibility
        const fileContents = typeof results === 'string' ? results : (results && results.length > 0 ? results[0] : null);
        if (!fileContents) {
          await terminal.consumeResults(ExecutionResults.from({ feedback: i18n.__("load_aborted") }));
        } else {
          try {
            SaveGame.checkSaveGameCompatible(fileContents, story.descriptor);
            await game.restart();
            await SaveGame.loadFromFile(fileContents);
            terminal.restart();
            await terminal.skip();
            await terminal.separator();
            await terminal.skip();
            await terminal.consumeResults(
              ExecutionResults.from({
                success: true,
                refresh: true,
                feedback: i18n.__("game_loaded"),
              })
            );
          } catch (e) {
            mainLog(LogLevel.ERROR, e);
            await terminal.openAlert(e);
            // gives the prompt back to the player
            await terminal.consumeResults(ExecutionResults.from({ feedback: i18n.__("load_aborted") }));
          }
        }
      });
    } catch (e) {
      await terminal.consumeResults(
        ExecutionResults.from({
          feedback: i18n.__("load_error", e),
        })
      );
    }
  }
}

module.exports = new BrewServices();
