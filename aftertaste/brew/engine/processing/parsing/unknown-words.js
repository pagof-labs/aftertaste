/**
 * Chooses the reply to a sentence with words which the player cannot use.
 *
 * A name is never quoted: "I do not understand trapdoor" would look false when the player discovers a trapdoor. The reply
 * depends only on the positions of the words, and never on whether the story has them, because it would reveal it.
 */
const { i18n } = require("../../../../core/i18n");
const { WordType } = require("../../adb/entities/word");

const VERBS = [
  WordType.command,
  WordType._d_action,
  WordType._0_action,
  WordType._1_action,
  WordType._2_action,
];
const LINKS = [WordType.preposition, WordType.particle];

const isVerb = (word) => VERBS.includes(word?.type);
const isLink = (word) => LINKS.includes(word?.type);
const isName = (word) => word != null && (word.type === WordType.name || Boolean(word.isIt || word.isAll));

/**
 * @param {Object[]} sentence - The words in the order of the input. The unknown ones have `isUnknown`
 * @param {boolean} isAnswer - Whether the game has asked something: then a sentence without a verb can be the answer
 * @returns {string[]} The key of the message, and its parameters
 */
function getUnknownWordsMessage(sentence, isAnswer) {
  // the verb comes first in English, and last in Japanese
  const words = i18n.isJapanese ? [...sentence].reverse() : sentence;
  // "north" is a verb by itself, but in "climb north" the verb is "climb"
  const verbIndex = words.findIndex((word, i) => isVerb(word) || (i === 0 && word.type === WordType.direction));

  if (verbIndex < 0) {
    const first = words.findIndex(({ isUnknown }) => isUnknown);
    if (isAnswer || isLink(words[first - 1])) return ["unknown_name"];
    return ["unknown_verb", words[first].text];
  }

  /** Whether the unknown words around a position cannot be a name, or a part of it */
  const isOutsideName = (index) => {
    if (index < verbIndex) return true;
    let [start, end] = [index, index];
    while (words[start - 1]?.isUnknown) start--;
    while (words[end + 1]?.isUnknown) end++;
    const [before, after] = [words[start - 1], words[end + 1]];
    // "open door using key"
    if (isName(before) && isName(after)) return true;
    // 扉を鍵を使って開ける: what is between a particle and the verb is not a name, which would have its own particle
    return i18n.isJapanese && isVerb(before) && isLink(after);
  };
  const quoted = words.filter((word, i) => word.isUnknown && isOutsideName(i)).map(({ text }) => text);
  if (quoted.length === 0) return ["unknown_name"];
  return ["cant_understand", (i18n.isJapanese ? quoted.reverse() : quoted).join(", ")];
}

module.exports = { getUnknownWordsMessage };
