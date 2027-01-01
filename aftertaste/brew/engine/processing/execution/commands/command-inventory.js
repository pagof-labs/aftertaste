const story = require("../../../game/story");
const { mainLog } = require("../../../utils/log");
const { Executor, ExecutionResults } = require("../base/executor");
const { Thing } = require("../../../adb/entities/thing");
const { describeAmount } = require("../../../adb/amounts");
const { Variable } = require("../../../adb/entities/variable");
const { fillValues } = require("../../../game/story-texts");
const { i18n } = require("../../../../../core/i18n");

/** The texts of the variables, such as "15 gold coins", also of those which cannot be dropped */
const describeVariables = () =>
  Variable.findAll()
    .filter(({ inventoryText, hiddenIfZero, value }) => inventoryText && !(hiddenIfZero && value === 0))
    .map((variable) => fillValues(describeAmount(variable, variable.value)));

class CommandInventory extends Executor {
  constructor(terminal, wordMap, toBeConfirmed) {
    super(terminal, wordMap, toBeConfirmed);
  }

  async execute() {
    let builder = "";

    builder += i18n.__("you_currently_own");
    let inventoryList = Thing.findAllByLocation(await story.getMainCharacter().getInventory(), true);
    const texts = describeVariables();
    if (inventoryList.length > 0) texts.unshift(Thing.describeList(inventoryList));
    if (texts.length == 0) {
      builder += "\n   - " + i18n.__("nothing") + " -";
    } else {
      builder += i18n.__("_space") + texts.join(i18n.__("_comma") + i18n.__("_space")) + i18n.__("_fullstop");
      for (const line of Thing.describeContents(inventoryList)) builder += "\n" + line;
    }

    return this.buildResults({ success: true, feedback: builder });
  }
}

exports.CommandInventory = CommandInventory;
