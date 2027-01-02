/**
 * Divides what the player typed in commands: "take lamp. look", "take lamp then look", "take lamp and go north". Each of them is
 * executed as if it was typed alone: see nextInput in terminal.js
 */
const { i18n } = require("../../../../core/i18n");
const { Word, WordType } = require("../../adb/entities/word");

const STOPS = { ascii: /[.;]+/, japanese: /[。｡．.；;]+/ };

/** What can be the beginning of a command */
const STARTS = [
  WordType.command,
  WordType.direction,
  WordType._d_action,
  WordType._0_action,
  WordType._1_action,
  WordType._2_action,
];

const THEN = "then";
const JOINTS = ["and", ","];

/** The older stories can have words with a dot: then the dots do not divide the commands */
function splitAtStops(line) {
  const stops = i18n.isJapanese ? STOPS.japanese : STOPS.ascii;
  const text = line.toLowerCase();
  const isInWord = Word.findAll().some(
    (word) => word.text && stops.test(word.text) && text.includes(word.text.toLowerCase()),
  );
  return isInWord ? [line] : line.split(stops);
}

/**
 * Divides a sentence also at "then", and at "and" or a comma before a verb: before a name they make a list
 * @param {string} sentence
 * @param {(word: Word) => boolean} isKnown - As for the tokenizers
 * @param {(text: string) => boolean} isCommand - Whether a text without a word is a command, such as "again"
 * @returns {string[]}
 */
function splitAtJoints(sentence, isKnown, isCommand) {
  // with their positions, to take the parts from the sentence as they were typed
  const tokens = [...sentence.matchAll(/,|[^\s,]+/g)].map(({ 0: text, index }) => ({
    text,
    index,
    end: index + text.length,
  }));
  const maxLength = Math.max(1, ...Word.findAll().map(({ text }) => text?.split(" ").length ?? 0));
  const isToken = (position, ...texts) => texts.includes(tokens[position]?.text.toLowerCase());

  /** The longest word of the story which starts at a position, as in the tokenizer */
  const findWord = (position) => {
    for (let length = Math.min(tokens.length - position, maxLength); length > 0; length--) {
      const word = Word.findKnownByTokens(
        isKnown,
        ...tokens.slice(position, position + length).map(({ text }) => text),
      );
      if (word) return { word, length };
    }
    return null;
  };

  const startsCommand = (position) => {
    let found = findWord(position);
    // "and please look"
    while (found?.word.type === WordType.stop_word) {
      position += found.length;
      found = findWord(position);
    }
    if (found) return STARTS.includes(found.word.type);
    return position === tokens.length - 1 && isCommand(tokens[position].text);
  };

  const parts = [];
  let start = 0;
  let position = 0;
  while (position < tokens.length) {
    const found = findWord(position);
    if (found) {
      position += found.length;
      continue;
    }
    // "then", but also ", and then"
    let next = position;
    while (isToken(next, ...JOINTS) && !findWord(next)) next++;
    const isThen = isToken(next, THEN) && !findWord(next);
    if (isThen) next++;
    if (isThen || (next > position && startsCommand(next))) {
      parts.push(tokens.slice(start, position));
      start = next;
    }
    position = Math.max(next, position + 1);
  }
  parts.push(tokens.slice(start));
  return parts.filter(({ length }) => length > 0).map((part) => sentence.slice(part[0].index, part.at(-1).end));
}

/**
 * @param {string} line - What the player typed
 * @param {(word: Word) => boolean} isKnown
 * @param {(text: string) => boolean} isCommand
 * @returns {string[]} The commands, at least one
 */
function splitCommands(line, isKnown, isCommand) {
  const sentences = splitAtStops(line).flatMap((sentence) =>
    i18n.isJapanese ? [sentence.trim()] : splitAtJoints(sentence, isKnown, isCommand),
  );
  const commands = sentences.filter(Boolean);
  return commands.length > 0 ? commands : [line];
}

module.exports = { splitCommands };
