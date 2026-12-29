const story = require("../../../game/story");
const { mainLog } = require("../../../utils/log");
const { Executor, ExecutionResults } = require("../base/executor");
const { Thing } = require("../../../adb/entities/thing");
const { i18n } = require("../../../../../core/i18n");

class CommandInventory extends Executor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  async execute() {
    let sep = i18n.__("_space");
    let builder = "";

    builder += i18n.__("you_currently_own");
    let inventoryList = Thing.findAllByLocation(await story.getMainCharacter().getInventory(), true);
    if (inventoryList.length == 0) {
      builder += "\n   - " + i18n.__("nothing") + " -";
    } else {
      for (let thing of inventoryList) {
        builder += sep + thing.getListCanonical();
        sep = i18n.__("_comma") + i18n.__("_space");
      }
      builder += i18n.__("_fullstop");
    }

    return this.buildResults({ success: true, feedback: builder });
  }
}

exports.CommandInventory = CommandInventory;
