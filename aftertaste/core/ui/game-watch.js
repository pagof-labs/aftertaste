const { sendToWeb } = require("./ipc-communication");
const { i18n } = require("../i18n");
const story = require("../../brew/engine/game/story");

// those which a script cannot run, because they need a file, but which do not change the game
const LEFT_OUT = ["save", "transcript"];

/** What the game waits for: "prompt" (a command), "enter" (a page of text), or null while it is executing something */
let waitsFor = null;
let isOn = false;
// what the player typed, until the game waits again: { text, success, answer, feedback, transition, finale, parts }.
// `parts` are the commands of the line which were executed: [{ text, builtIn }]
let command = null;
let hasPauses = true;

/** The result of the line, as if what a script cannot run was not there. If there is nothing else, it is a command as the others */
function createResult({ parts, ...result }) {
  const kept = parts.filter(({ builtIn }) => !LEFT_OUT.includes(builtIn));
  const { builtIn = null } = (kept.length > 0 ? kept : parts).at(-1) ?? {};
  const isChanged = kept.length > 0 && kept.length < parts.length;
  const text = isChanged ? kept.map((part) => part.text).join(i18n.__("_fullstop") + i18n.__("_space")) : result.text;
  return { ...result, text, builtIn, answer: joinTexts(result.answer), feedback: joinTexts(result.feedback) };
}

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
    sendToWeb("command-result", createResult(command));
  }
  command = null;
  sendState();
};

/** To be called when the player did what the game was waiting for, with the text of a command */
exports.gameGoesOn = (text = null) => {
  waitsFor = null;
  command =
    text === null ? null : { text, success: null, answer: [], feedback: [], transition: null, finale: null, parts: [] };
};

/** Whether the game waits for the player, and is not executing anything */
exports.isWaiting = () => waitsFor !== null;

/** To be called before each command of what the player typed */
exports.commandStarts = (text) => {
  command?.parts.push({ text, builtIn: null });
};

/** To be called if the command is one of those which every story has, with its canonical name, such as "save" */
exports.commandIsBuiltIn = (name) => {
  if (!command) return;
  if (command.parts.length === 0) exports.commandStarts(command.text);
  command.parts.at(-1).builtIn = name;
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
