import { openLiveLink } from "../../common/live-link.js";
import { dataMap } from "./db/data-map.svelte.js";
import { isScriptChanged } from "./script/script-files.js";
import { ScriptRunner } from "./script/script-runner.svelte.js";

/**
 * While the builder is connected to a game, dataMap has the state of that game instead of the written story, and nothing can
 * be changed. The engine of the builder does not know it: it always has the written story
 */
class LiveMode {
  isOn = $state(false);
  /** Those passed in the game: the other automatic variables come from the entities */
  turns = $state(0);
  /** The number of the last command in the game */
  chance = $state(1);
  /** Why it ended, if the user did not end it from here */
  notice = $state("");
  /** The script of a session which the game ended, if it has unsaved changes: the panel asks what to do with it */
  unsavedScript = $state.raw(null);
  /** Of the script, or null if there is no session */
  runner = $state.raw(null);

  // what the runner does not know of the script
  #file = $state.raw({});

  #link = null;
  // the rows of the written story, of the types which the game changes
  #written = $state.raw({});

  /** The rows as they are in the story, also while the others show the game */
  getWritten(type) {
    return this.#written[type] ?? dataMap.get(type);
  }

  /** The script as it is now: see script-files.js */
  get script() {
    return this.runner && { ...this.#file, text: this.runner.text, breakpoints: this.runner.breakpoints };
  }

  /** To be called with what saveScript returns */
  markScriptSaved(changes) {
    this.#file = { ...this.#file, ...changes };
  }

  /**
   * Waits for a game, which must be opened after this. The live mode is on when the game answers
   * @param {number} key - The one of the story, for the game
   * @param {Object} script - See script-files.js. It can be empty
   */
  async connect(key, script) {
    this.exit();
    this.notice = "";
    this.#link = await openLiveLink({
      key,
      role: "builder",
      onMessage: (message) => this.#receive(message),
      onClosed: () => {
        if (isScriptChanged(this.script)) this.unsavedScript = this.script;
        this.#end();
        this.notice = "The game is not connected any more: this is the story as you wrote it";
      },
    });
    const { send } = this.#link;
    this.#file = script;
    this.runner = new ScriptRunner(script, send);
  }

  /** Shows the written story again. The game goes on, as a normal one */
  exit() {
    this.#link?.close();
    this.#end();
  }

  step() {
    this.runner?.step();
    this.#sendProgress();
  }

  /** Returns whether it could be done */
  runLine(line) {
    const isStarted = this.runner?.runLine(line) ?? false;
    this.#sendProgress();
    return isStarted;
  }

  run() {
    this.runner?.run();
    this.#sendProgress();
  }

  pause() {
    this.runner?.pause();
    this.#sendProgress();
  }

  /** Starts the game again, and the script from its first command */
  restart() {
    this.runner?.restart();
    this.#sendProgress();
  }

  editScript(text) {
    this.runner?.edit(text);
    this.#sendProgress();
  }

  #end() {
    this.#link = null;
    for (const [type, rows] of Object.entries(this.#written)) dataMap.set(type, rows);
    this.#written = {};
    this.runner = null;
    this.turns = 0;
    this.chance = 1;
    this.isOn = false;
  }

  #receive({ type, ...message }) {
    switch (type) {
      case "state":
        this.turns = message.turns;
        this.chance = message.chance;
        this.#show(message.entities);
        this.runner?.handleState(message.waitsFor);
        break;
      case "result":
        this.runner?.handleResult(message);
        break;
      case "refused":
        this.runner?.handleRefused();
        break;
      case "next":
        return this.step();
      case "run":
        return this.run();
      case "pause":
        return this.pause();
      case "restart":
        return this.restart();
    }
    this.#sendProgress();
  }

  #show(entities) {
    if (!this.isOn) {
      this.#written = Object.fromEntries(Object.keys(entities).map((type) => [type, dataMap.get(type)]));
      this.isOn = true;
    }
    for (const [type, rows] of Object.entries(entities)) dataMap.set(type, rows);
  }

  /** The game has the same controls */
  #sendProgress() {
    if (!this.runner) return;
    const { next, canStart, isRunning } = this.runner;
    this.#link?.send({ type: "script", script: { next: next?.command ?? "", canStart, isRunning } });
  }
}

export const liveMode = new LiveMode();
