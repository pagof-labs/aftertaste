const { i18n } = require("../../../../../core/i18n");
const { Thing } = require("../../../adb/entities/thing");
const story = require("../../../game/story");
const { Executor } = require("./executor");

const COMMANDS = ["drink beer", "drink can", "drink can of beer"];
const BEER = { text: "can of beer" };

/**
 * An easter egg: the can of beer of the new stories can be drunk, although they have no words or consequences for it. It is
 * used only for the inputs with unknown words, so what the author writes comes first.
 */
class DrinkBeerExecutor extends Executor {
  beer;

  constructor(terminal, beer) {
    super(terminal);
    this.beer = beer;
  }

  /** Returns null if the input is something else, or if the main character has no beer */
  static create(terminal, input, stopWords) {
    const ignored = stopWords.map(({ text }) => text.toLowerCase());
    const tokens = input.toLowerCase().split(/\s+/).filter((token) => token && !ignored.includes(token));
    if (!COMMANDS.includes(tokens.join(" "))) return null;

    const beer = Thing.findVisibleByLocationAndCanonical(story.getMainCharacter().getInventory(), BEER);
    return beer && new DrinkBeerExecutor(terminal, beer);
  }

  execute() {
    this.beer.update({ visible: false });
    return this.buildResults({ success: true, feedback: i18n.__("terrible_aftertaste") });
  }
}

exports.DrinkBeerExecutor = DrinkBeerExecutor;
