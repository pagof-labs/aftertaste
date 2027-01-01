const { sendToWeb } = require("./ipc-communication");
const story = require("../../brew/engine/game/story");

/** What the game waits for: "prompt" (a command), "enter" (a page of text), or null while it is executing something */
let waitsFor = null;
let isOn = false;
// the command which is being executed, until the game waits again: { text, success, builtIn, answer, feedback, transition, finale }
let command = null;
let hasPauses = true;

/** In only one line */
const joinTexts = (texts) => texts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

function sendState() {
  if (!isOn) return;
  const { turns, chance } = story;
  sendToWeb("game-state", { waitsFor, turns, chance, entities: story.getGameState() });
}

/** Sends the state of the game to the page from now on, for the live mode of the builder. The first one is sent at once */
exports.watchGame = (on) => {
  isOn = on;
  sendState();
};

/** Whether the game stops at each page of text, and draws slowly: not while the author is debugging the story */
exports.setPauses = (on) => {
  hasPauses = on;
};
exports.hasPauses = () => hasPauses;

/** To be called when the game starts to wait for the player, after telling it to the page */
exports.gameWaits = (what) => {
  waitsFor = what;
  if (command && command.success !== null && isOn) {
    sendToWeb("command-result", { ...command, answer: joinTexts(command.answer), feedback: joinTexts(command.feedback) });
  }
  command = null;
  sendState();
};

/** To be called when the player did what the game was waiting for, with the text of a command */
exports.gameGoesOn = (text = null) => {
  waitsFor = null;
  command = text === null ? null : { text, success: null, builtIn: null, answer: [], feedback: [], transition: null, finale: null };
};

/** Whether the game waits for the player, and is not executing anything */
exports.isWaiting = () => waitsFor !== null;

/** To be called if the command is one of those which every story has, with its canonical name, such as "save" */
exports.commandIsBuiltIn = (name) => {
  if (command) command.builtIn = name;
};

/** To be called with each text which is printed: those before a transition or a finale are the answer to the command */
exports.gamePrints = (text) => {
  if (command && !command.transition && !command.finale) command.answer.push(text);
};

/** To be called with the texts of the answer which the author wrote, and not the engine */
exports.storyAnswers = (texts) => {
  if (command) command.feedback.push(...texts);
};

/** To be called when a transition starts, with the name of its text group. Only the first one counts */
exports.transitionStarts = (name) => {
  if (command) command.transition ??= name;
};

/** The same for a finale */
exports.finaleStarts = (name) => {
  if (command) command.finale = name;
};

/** To be called when it is known whether the command succeeded, and before the game waits again. Only the first one counts */
exports.commandDone = (success) => {
  if (command && command.success === null) command.success = Boolean(success);
};
