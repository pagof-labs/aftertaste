import {
  createLineMover,
  describeResult,
  findEnd,
  insertCommand,
  parseScript,
  setResult,
  shiftLines,
} from "./game-script.js";

// They need a file, or end the session
const NOT_RECORDED = ["save", "transcript", "load", "quit"];

/**
 * Runs a script in the connected game, a command at a time, and adds to it the commands which the user types there. It only
 * reacts to what the game says, without timers, which are slow while the tab is in the background
 */
export class ScriptRunner {
  text = $state("");
  // "step" until the next command is done, "run" until the end, an unexpected failure or a breakpoint, or null
  mode = $state(null);
  // whether a command was sent, and its result is not known yet
  isExecuting = $state(false);
  // the numbers of the lines
  done = $state.raw([]);
  failed = $state.raw([]);
  // those which had to fail, and did not
  unexpected = $state.raw([]);
  breakpoints = $state.raw([]);

  // the lines before this one were already run, or skipped. While a command is executed, it is its line
  #line = $state(1);
  // "prompt", "enter" (the end of a finale), or null
  #waitsFor = $state(null);
  #send;
  #isAtBreakpoint = false;
  #mustRestart = false;

  /**
   * @param {{ text: string, breakpoints?: number[] }} script
   * @param {(message: Object) => void} send - To the game
   */
  constructor({ text, breakpoints = [] }, send) {
    this.#setText(text);
    this.breakpoints = breakpoints;
    this.#send = send;
  }

  /** The next command, or null at the end */
  get next() {
    return parseScript(this.text).find(({ line }) => line >= this.#line) ?? null;
  }

  /** The line of the next command, or the blank one under the script */
  get position() {
    return this.next?.line ?? findEnd(this.text).line;
  }

  get isRunning() {
    return this.mode === "run";
  }

  get canStart() {
    return Boolean(this.next) && this.#isIdle;
  }

  get #isIdle() {
    return !this.mode && !this.isExecuting && this.#waitsFor !== "enter";
  }

  /** Runs the next command */
  step() {
    this.#start("step");
  }

  /**
   * Runs the command of a line, also if it was already run. The script goes on from there: the lines in between are skipped
   * @returns {boolean} Whether it could be done
   */
  runLine(line) {
    if (!this.#isIdle || !parseScript(this.text).some((command) => command.line === line)) return false;
    this.#line = line;
    this.#start("step");
    return true;
  }

  /** Runs the commands until the end, an unexpected failure or a breakpoint. The one where the script is stopped does not count */
  run() {
    this.#start("run");
  }

  /** Stops after the command which is being executed */
  pause() {
    this.mode = null;
  }

  /** Starts the game again, as soon as it is not executing anything. The script follows when the game has done it */
  restart() {
    this.mode = null;
    this.#mustRestart = true;
    this.#goOn();
  }

  /** The user changed the text: the marks follow their lines. The editor does the same with the breakpoints */
  edit(text) {
    if (text === this.text) return;
    const move = createLineMover(this.text, text);
    const moveAll = (lines) => lines.map(move).filter(({ isKept }) => isKept).map(({ line }) => line);
    this.done = moveAll(this.done);
    this.failed = moveAll(this.failed);
    this.unexpected = moveAll(this.unexpected);
    this.#line = move(this.#line).line;
    this.#setText(text);
  }

  /** To be called when the game tells what it waits for: "prompt", "enter", or null */
  handleState(waitsFor) {
    this.#waitsFor = waitsFor;
    this.#goOn();
  }

  /**
   * To be called for each result
   * @param {Object} result - See commandResult in main-worker.js. isScript is false for a command typed by the user
   */
  handleResult(result) {
    const { text, success, builtIn, isScript } = result;
    if (isScript) {
      if (this.isExecuting) this.#finishCommand(result);
    } else if (success && builtIn === "restart") {
      this.#reset();
    } else if (success && !NOT_RECORDED.includes(builtIn)) {
      this.#record(describeResult(text, result));
    }
  }

  /** To be called when the game did not accept a command, because the user was faster. It is sent again at the next prompt */
  handleRefused() {
    this.isExecuting = false;
  }

  #setText(text) {
    this.text = text;
    if (!this.next) this.text = findEnd(text).text;
  }

  #start(mode) {
    if (!this.canStart) return;
    this.mode = mode;
    this.#isAtBreakpoint = true;
    this.#goOn();
  }

  #finishCommand(result) {
    const { next } = this;
    const mustFail = next?.line === this.#line && Boolean(next.mustFail);
    this.isExecuting = false;
    this.text = setResult(this.text, this.#line, result);
    // it can have the mark of a previous run
    const isOther = (line) => line !== this.#line;
    this.done = this.done.filter(isOther);
    this.failed = this.failed.filter(isOther);
    this.unexpected = this.unexpected.filter(isOther);
    if (result.success && mustFail) this.unexpected = [...this.unexpected, this.#line];
    else if (result.success) this.done = [...this.done, this.#line];
    else this.failed = [...this.failed, this.#line];
    this.#line++;
    this.#setText(this.text);
    // a command which had to fail never stops the script
    if ((!result.success && !mustFail) || !this.next || this.mode === "step") this.mode = null;
  }

  #record(command) {
    const { position } = this;
    this.done = [...shiftLines(this.done, position), position];
    this.failed = shiftLines(this.failed, position);
    this.unexpected = shiftLines(this.unexpected, position);
    this.breakpoints = shiftLines(this.breakpoints, position);
    this.#line = position + 1;
    this.#setText(insertCommand(this.text, position, command));
  }

  #reset() {
    this.mode = null;
    this.isExecuting = false;
    this.done = [];
    this.failed = [];
    this.unexpected = [];
    this.#line = 1;
  }

  #goOn() {
    if (!this.#waitsFor || this.isExecuting) return;
    if (this.#mustRestart) {
      this.#mustRestart = false;
      this.#waitsFor = null;
      this.#send({ type: "restart" });
      return;
    }
    // the last ENTER of a finale closes the game: it is left to the user
    if (this.#waitsFor === "enter") this.mode = null;
    const { next } = this;
    if (!next) this.mode = null;
    if (!this.mode) return;
    if (this.isRunning && !this.#isAtBreakpoint && this.breakpoints.includes(next.line)) {
      this.mode = null;
      return;
    }
    this.#isAtBreakpoint = false;
    this.#waitsFor = null;
    this.isExecuting = true;
    this.#line = next.line;
    this.#send({ type: "command", text: next.command });
  }
}
