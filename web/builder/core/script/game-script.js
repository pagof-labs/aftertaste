// Game scripts: a command for each line. The empty lines are ignored, and what follows a # is a comment.
// A command after a @ is expected to fail.
// Except parseScript, these functions expect a normalized text. The lines are counted from 1

/** The text as the editor has it: a file can come from another program */
export const normalizeText = (text) => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");

/**
 * @param {string} text
 * @returns {Array<{ line: number, command: string, mustFail?: true }>}
 */
export const parseScript = (text) =>
  normalizeText(text)
    .split("\n")
    .map((content, index) => {
      const [, mark, command] = content.replace(/#.*/, "").match(/^\s*(@?)\s*(.*?)\s*$/);
      return { line: index + 1, command, ...(mark && { mustFail: true }) };
    })
    .filter(({ command }) => command);

/**
 * The first blank line under the script, where the run position is at the end
 * @returns {{ line: number, text: string }} With the text, where the line is added if it was missing
 */
export function findEnd(text) {
  const lines = text.split("\n");
  const line = lines.findLastIndex((content) => content.trim()) + 2;
  return { line, text: line > lines.length ? `${text}\n` : text };
}

/** Adds a command before a line */
export const insertCommand = (text, line, command) => text.split("\n").toSpliced(line - 1, 0, command).join("\n");

const changeLine = (text, line, change) =>
  text
    .split("\n")
    .map((content, index) => (index === line - 1 ? change(content) : content))
    .join("\n");

const MAX_COLUMNS = 200;
const FEEDBACK = "feedback: ";
const SEPARATOR = " # ";

const truncate = (text, length) => (text.length <= length ? text : `${text.slice(0, length - 3).trimEnd()}...`);

/**
 * A command with a comment on the same line which says what it did: "feedback: ... # transition: ... # finale: ...", or only
 * some of them. It replaces the comment of the line, if any. If there is nothing to say, only an old feedback is removed.
 * The feedback is what the author wrote for that command. Without it, only a failure has the answer of the engine
 * @param {string} content - Of the line
 * @param {Object} result - See commandResult in main-worker.js
 */
export function describeResult(content, { success, answer, feedback, transition, finale }) {
  const [start] = content.split("#", 1);
  const command = start.trimEnd();
  const text = feedback || (success ? "" : answer);
  const names = [transition && `transition: ${transition}`, finale && `finale: ${finale}`].filter(Boolean).join(SEPARATOR);
  if (!text && !names) return removeFeedback(command, content.slice(start.length + 1).trim(), content);

  // the names are more useful than the end of the feedback
  const room = MAX_COLUMNS - command.length - SEPARATOR.length;
  const textRoom = room - FEEDBACK.length - (names ? names.length + SEPARATOR.length : 0);
  const comment = [text && FEEDBACK + truncate(text, Math.max(textRoom, 10)), names].filter(Boolean).join(SEPARATOR);
  return command + SEPARATOR + truncate(comment, Math.max(room, 10));
}

/** What the user wrote stays, and also the names */
function removeFeedback(command, comment, content) {
  if (!comment.startsWith(FEEDBACK.trim())) return content;
  const names = comment.search(/ # (transition|finale): /);
  return names < 0 ? command : command + comment.slice(names);
}

/** As describeResult, for a line of a script */
export const setResult = (text, line, result) => changeLine(text, line, (content) => describeResult(content, result));

/** Where the lines are after an insertion before `line` */
export const shiftLines = (lines, line) => lines.map((number) => (number >= line ? number + 1 : number));

/**
 * Finds where the lines are after the user edited the text
 * @returns {(line: number) => { line: number, isKept: boolean }} If the line was deleted, `line` is the one which took its place
 */
export function createLineMover(oldText, newText) {
  const [before, after] = [oldText.split("\n"), newText.split("\n")];
  const shortest = Math.min(before.length, after.length);
  let start = 0;
  while (start < shortest && before[start] === after[start]) start++;
  let end = 0;
  while (end < shortest - start && before.at(-1 - end) === after.at(-1 - end)) end++;

  const offset = after.length - before.length;
  return (line) => {
    // also the lines which were changed without adding or deleting others
    if (line <= start || (offset === 0 && line <= before.length)) return { line, isKept: true };
    if (line > before.length - end) return { line: line + offset, isKept: true };
    // the end of the changed lines can only be shorter
    return { line: start + 1, isKept: false };
  };
}

/** Whether two texts are the same script. The blank lines at the end do not count: the run position needs one */
export const isSameText = (a, b) => a.trimEnd() === b.trimEnd();
