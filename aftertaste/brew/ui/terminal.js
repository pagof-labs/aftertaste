const { i18n } = require("../../core/i18n");
const { sendToWeb, setTerminalInputListener, injectServices } = require("../../core/ui/controller");
const {
  commandDone,
  commandIsBuiltIn,
  commandStarts,
  finaleStarts,
  hasPauses,
  storyAnswers,
  transitionStarts,
} = require("../../core/ui/game-watch");
const { isDarkHere } = require("../engine/game/darkness");
const story = require("../engine/game/story");
const { fillValues, fillStableValues } = require("../engine/game/story-texts");
const { ExecutionResults } = require("../engine/processing/execution/base/executor");
const { passTurn, takeSnapshot } = require("../engine/processing/execution/time");
const conversation = require("../engine/processing/parsing/conversation");
const knowledge = require("../engine/processing/parsing/knowledge");
const InputParser = require("../engine/processing/parsing/input-parser");
const { mainLog } = require("../engine/utils/log");
const { delay } = require("../engine/utils/utils");
const TerminalBase = require("./terminal/terminal-base");
const terminalStyles = require("./terminal/terminal-styles");
const pjson = require("../../../package.json");
const { deltas } = require("../../core/deltas");

const NBSP = "\u00a0";

class Terminal extends TerminalBase {
  static finale;

  // without the turns and the random numbers, which must not make the game print it again
  lastLocationDescription;
  lastLocationId;
  wasDark = false; // at the last description
  inLoading = false;
  currentLoadingFrame = 0;
  inGame = false;
  // the commands of the last line which are still to be executed: "look" of "take lamp. look"
  commands = [];

  constructor() {
    super();
    setTerminalInputListener(async (line) => {
      this.isImageOld = true;
      const [command, ...others] = InputParser.split(line);
      this.commands = others;
      await this.runCommand(command);
    });
  }

  async runCommand(command) {
    commandStarts(command);
    const results = await this.executeInput(command);
    if (results != null) {
      if (!(results instanceof ExecutionResults)) {
        throw results;
      }
      await this.consumeResults(results);
    } else {
      this.commands = [];
      commandDone(false);
    }
  }

  /** Goes on with the next command of the line, or waits for the player. To be called instead of openInput after a command */
  async nextInput() {
    const [command, ...others] = this.commands;
    if (command === undefined) {
      await this.openInput();
      return;
    }
    this.commands = others;
    // as what the player types: it is not a part of the answer
    sendToWeb("terminal-print", `> ${command}`);
    await this.runCommand(command);
  }

  get story() {
    return story;
  }

  restart() {
    this.lastLocationDescription = null;
    this.lastLocationId = null;
    this.imgSeen = [];
    this.commands = [];
    conversation.clear();
  }

  /** Starts the story again, without the intro */
  async restartStory(services) {
    await services.game.restart();
    this.restart();
    await this.skip();
    await this.separator();
    await this.skip();
    await this.consumeResults(
      ExecutionResults.from({ success: true, refresh: true, feedback: i18n.__("game_restarted") })
    );
  }

  dottedString(n, str) {
    let res = "";
    if (str) {
      res = ".".repeat((n - str.length) / 2 - 1) + " " + str + " " + ".".repeat((n - str.length) / 2 - 1);
    } else {
      res = ".".repeat(n);
    }
    return (res.length < n ? res + "." : res).replaceAll(" ", NBSP);
  }

  centeredString(n, str) {
    let res = "";
    if (str) {
      res = " ".repeat((n - str.length) / 2 - 1) + " " + str + " " + " ".repeat((n - str.length) / 2 - 1);
    } else {
      res = " ".repeat(n);
    }
    return (res.length < n ? res + " " : res).replaceAll(" ", NBSP);
  }

  start() {
    deltas.clear();
    conversation.clear();
    if (story.introId) {
      story.getMainCharacter().remember(story.introId);
    }
  }

  async loading() {
    this.inLoading = true;
    await this.print(NBSP);
    await this.print(NBSP);
    await this.loadingFrame();
  }

  loadingFrames = [".", "\n.", `\n${NBSP}.`, `${NBSP}.`];
  async loadingFrame() {
    if (this.inLoading) {
      await this.pull(1);
      await this.print(this.loadingFrames[this.currentLoadingFrame]);
      this.currentLoadingFrame = (this.currentLoadingFrame + 1) % this.loadingFrames.length;
      setTimeout(() => {
        terminal.loadingFrame();
      }, 100);
    }
  }

  async stopLoading() {
    this.inLoading = false;
    await this.pull(2);
  }

  async prelude() {
    knowledge.clear();
    await this.stopLoading();

    this.inGame = true;
    this.imgSeen = [];

    let title = story.descriptor.title;
    let subtitle = story.descriptor.subtitle;
    let author = story.descriptor.author;

    let player = new TextPlayer();
    const version = pjson.version;
    const introFrames = [
      "",
      "",
      "s",
      "t",
      "a",
      "r",
      "t",
      "i",
      "n",
      "g",
      "",
      "",
      "",
      "Aftertaste",
      "",
      version,
      "",
      "",
      "",
      title,
      `( ${subtitle} )`,
      i18n.__("by_author", author),
      "",
    ];
    const off = 8;
    const maxW = 124.0;
    const maxH = introFrames.length;
    for (let k = 0; k < maxH + 1; k++) {
      let i = 0 - off + ((k + off) * (k + off) * (off + maxW - 1)) / (off + maxH) / (off + maxH);
      player.header.push(this.dottedString(i, introFrames[k]));
    }

    if (story.introId) {
      player.pages.push(...story.intro);
    }

    // the transcript starts with the intro, without the animation
    player.onHeaderShown = () => this.startTranscript();
    player.onFinish = async () => {
      await terminal.skip();
      await terminal.separator();
      await terminal.skip();
      await terminal.showLocation();
      terminal.start();
      await terminal.openInput();
    };
    player.finishAction = "begin_adventuring";

    await player.start();
  }

  /** @param {TextGroup[]} [others] - To be shown after it, unless the player has already read them */
  async transition(transition, others = []) {
    story.getMainCharacter().remember(transition.id);
    transitionStarts(transition.name);
    await this.showStatusLine();

    let player = new TextPlayer();
    const texts = transition.getTexts().map((item) => item.text);
    player.pages.push(...texts);
    player.onFinish = async () => {
      // await terminal.skip();
      const [next, ...rest] = others.filter((other) => !story.getMainCharacter().remembers(other));
      if (next) await terminal.transition(next, rest);
      else await terminal.nextInput();
    };
    player.finishAction = "continue";
    await this.closeInput();
    await this.skip(2);
    await player.start();
  }

  async finale(finale) {
    let player = new TextPlayer();

    let texts = finale.getTexts().map((item) => item.text);
    player.pages.push(...texts);
    player.footer.push(NBSP);
    player.footer.push(this.centeredString(124, i18n.__("the_end_title")));
    player.footer.push(NBSP);
    player.onFinish = async () => {
      this.close();
      await injectServices(async (services) => {
        services.game.clear();
        await services.game.close();
      });
    };
    player.finishAction = "finish_game";
    player.waitsAtEnd = true; // the game closes, and nobody could read the finale
    await this.closeInput();
    await player.start();
  }

  async showLocation() {
    let location = story.getMainCharacter().getLocation();
    await this.printLocationImage(location);
    this.lastLocationDescription = fillStableValues(location.getDescription());
    this.lastLocationId = location.id;
    this.wasDark = isDarkHere();
    const description = fillValues(location.getDescription());
    await this.primary(description);
    knowledge.read(description);
    story.addLocation(location.name);
    // await this.skip();
  }

  async executeInput(input) {
    let results = null;
    story.rollChance();

    const asked = conversation.question;
    let executor = await InputParser.parse(this, input);
    // what waited for the answer comes after what was typed with it
    if (asked && conversation.isAnswer) this.commands = [...this.commands, ...asked.rest];
    if (executor?.isUnderstood) conversation.question = null;
    if (executor != null) {
      story.incInputs();
      if (executor.builtInName) commandIsBuiltIn(executor.builtInName);
      const snapshot = takeSnapshot();
      results = await executor.execute();
      const question = results?.question;
      // the answer runs the same command again, or only the last one of its steps
      if (question) {
        conversation.question = { ...question, executor: question.executor ?? executor, rest: this.commands };
        this.commands = [];
      }
      // a question takes no turn, because nothing has been done yet, unless it comes after other steps
      if (!executor.builtInName && results.success && (!question || results.steps?.length > 1)) {
        story.incActions();
        // what happens by itself waits until the player has read the results: see consumeResults
        results.snapshot = snapshot;
      }
    } else {
      this.commands = [];
      await this.error(i18n.__("cant_understand_sentence"));
      commandDone(false);
      await this.openInput();
      // await this.skip();
    }

    return results;
  }

  /** Prints the answer to a command */
  async printResults({ feedback, style, texts: storyTexts, hasUnknownWords }) {
    // not the feedback, which can repeat what the player typed
    const texts = storyTexts.map(fillValues);
    storyAnswers(texts);
    for (const text of hasUnknownWords ? texts : [feedback, ...texts]) knowledge.read(text);
    if (feedback) {
      switch (style) {
        case terminalStyles.HILIGHT:
          await this.hilight(feedback);
          break;
        case terminalStyles.PRIMARY:
          await this.primary(feedback);
          break;
        case terminalStyles.SECONDARY:
          await this.secondary(feedback);
          break;
        case terminalStyles.ERROR:
          await this.error(feedback);
          break;
        default:
          await this.success(feedback);
          break;
      }
    }
    for (const text of texts) await this.primary(text);
  }

  /** Prints what happened by itself after a command */
  async printEvents({ texts: storyTexts }) {
    const texts = storyTexts.map(fillValues);
    storyAnswers(texts);
    for (const text of texts) {
      knowledge.read(text);
      await this.primary(text);
    }
  }

  /** Whether a light has appeared or disappeared since the last description, e.g. because a lamp was lit */
  hasLightChanged() {
    return this.lastLocationId != null && this.wasDark !== isDarkHere();
  }

  /** Describes the location again if it is another one, or if it has changed. Returns whether it did */
  async showChangedLocation() {
    const location = story.getMainCharacter().getLocation();
    // two locations can have the same description
    const isChanged =
      location.id !== this.lastLocationId ||
      fillStableValues(location.getDescription()) != this.lastLocationDescription;
    if (isChanged) await this.showLocation();
    return isChanged;
  }

  /** After an error the rest of the line is ignored. The live mode has only one result for the whole line */
  finishCommand({ success, steps }) {
    const isLast = this.commands.length === 0;
    const isDone = Boolean(success) && (steps ?? []).every((step) => step.success);
    if (!isDone) this.commands = [];
    if (isLast) commandDone(success);
    else if (!isDone) commandDone(false);
  }

  async consumeResults(results) {
    if (results != null) {
      // with a closed prompt these are not the last ones: e.g. a restart waits for the confirmation
      if (results.openInput) this.finishCommand(results);
      for (const step of results.steps ?? [results]) await this.printResults(step);

      let lastLineSkipped = Boolean(results.refresh || this.hasLightChanged()) && (await this.showChangedLocation());

      // the time passes now, so that who leaves or arrives does it after the description. Not after the end of the story
      if (results.snapshot && !this.findFinale(results)) results.events = passTurn(results.snapshot);
      const { events } = results;
      if (events?.texts.length > 0) {
        await this.printEvents(events);
        lastLineSkipped = false;
      }
      if ((events?.refresh || this.hasLightChanged()) && (await this.showChangedLocation())) lastLineSkipped = true;

      // also before the pages of a transition or of a finale
      await this.removeOldImage();

      if (!(await this.checkForFinale(results, lastLineSkipped))) {
        if (!(await this.checkForTransition(results))) {
          if (results.openInput) {
            await this.nextInput();
          } else {
            await this.closeInput();
          }
        }
      }
    }
  }

  /** The transition to show after a command, or null. Each one is shown only once */
  findTransition(results) {
    const mainCharacter = story.getMainCharacter();
    const characterTransition = mainCharacter.getStatus().getTransition();
    const locationTransition = mainCharacter.getLocation().getStatus().getTransition();
    const isNew = (transition) => transition != null && !mainCharacter.remembers(transition);

    if (isNew(characterTransition)) return characterTransition;
    const transition = results.transition ?? locationTransition;
    return isNew(transition) ? transition : null;
  }

  async checkForTransition(results) {
    const mainCharacter = story.getMainCharacter();
    const { transition, events } = results;
    // the events can have others, which must not replace the one of the command
    const transitions = [this.findTransition(results), ...(events ? [transition, ...events.transitions] : [])];
    const [first, ...others] = new Set(transitions.filter((item) => item && !mainCharacter.remembers(item)));
    if (!first) return false;
    await this.transition(first, others);
    return true;
  }

  /** The finale to show after a command, or null */
  findFinale(results) {
    const mainCharacter = story.getMainCharacter();
    return (
      mainCharacter.getStatus().getFinale() ??
      results.finale ??
      results.events?.finale ??
      mainCharacter.getLocation().getStatus().getFinale() ??
      null
    );
  }

  async checkForFinale(results, lastLineSkipped) {
    const finale = this.findFinale(results);
    if (finale != null) {
      this.commands = [];
      commandDone(results.success);
      finaleStarts(finale.name);
      await this.showStatusLine();
      if (!lastLineSkipped) {
        await this.skip();
      }
      await this.closeInput();
      await this.pressEnterToContinue(async () => {
        await this.pull(2);
        await this.skip(1);
        await this.finale(finale);
      });
      return true;
    }

    return false;
  }

  /** Gives the prompt back to the player after an unexpected error */
  async recover() {
    // otherwise its frames would replace the message
    if (this.inLoading) await this.stopLoading();
    this.commands = [];
    await this.error(i18n.__("unexpected_error"));
    commandDone(false);
    if (this.inGame) {
      await this.openInput();
    }
  }

  close() {
    this.commands = [];
    this.inGame = false;
  }
}

let terminal = new Terminal();
module.exports = terminal;

///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

/** A class managing complex text flow sequences */
class TextPlayer {
  totalPages = 0;
  header = [];
  pages = [];
  footer = [];
  onHeaderShown;
  onFinish;
  defaultAction = "continue";
  finishAction = "continue";
  waitsAtEnd = false; // also if the game has no pauses

  async start() {
    // ViewHelper.applySkin();

    this.totalPages = this.pages.length;
    if (this.header.length > 0) {
      await terminal.skip();
      for (let i in this.header) {
        await terminal.print(this.header[i], ["fixed-width"]);
        const delta = Math.min(300, (1.0 / i ** 1.35) * 600);
        if (hasPauses()) await delay(delta);
      }
      await this.onHeaderShown?.();
      if (this.totalPages > 0) {
        await terminal.pressEnterToContinue(async () => {
          await terminal.pull(2);
          await this.next();
        });
      } else {
        await this.finish();
      }
    } else if (this.totalPages > 0) {
      await terminal.pull();
      await this.next();
    } else {
      await this.finish();
    }
  }

  async next() {
    const page = fillValues(this.pages.shift());
    await terminal.secondary(page);
    knowledge.read(page);

    if (this.pages.length > 0) {
      await terminal.pressEnterTo(async () => {
        await terminal.pull(2);
        await this.next();
      }, i18n.__(this.pages.length > 0 || (this.pages.length == 0 && this.footer.length > 0) ? this.defaultAction : this.finishAction));
    } else {
      if (this.totalPages > 0) {
        await terminal.pressEnterTo(async () => {
          await terminal.pull(3);
          if (this.footer.length > 0) {
            await this.finish();
          } else if (this.onFinish != null) {
            await this.onFinish();
          }
        }, i18n.__(this.pages.length > 0 || this.finishAction));
      }
    }
  }

  async finish() {
    for (let line of this.footer) {
      await terminal.print(line, ["fixed-width"]);
    }

    if (this.onFinish) {
      await terminal.pressEnterTo(async () => {
        await terminal.pull(2);
        await this.onFinish();
      }, i18n.__(this.finishAction), this.waitsAtEnd);
    }
  }
}
