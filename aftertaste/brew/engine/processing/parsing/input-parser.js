const { i18n, ParseLocale } = require("../../../../core/i18n");
const { Character } = require("../../adb/entities/character");
const { Word, WordEntityType, WordType } = require("../../adb/entities/word");
const { getKinds } = require("../../adb/word-kinds");
const { mainLog } = require("../../utils/log");
const { DrinkBeerExecutor } = require("../execution/base/drink-beer-executor");
const { AllActionExecutor } = require("../execution/actions/one/all-action-executor");
const { ListActionExecutor } = require("../execution/actions/one/list-action-executor");
const { AskObjectExecutor } = require("../execution/base/ask-object-executor");
const { DispatchExecutor } = require("../execution/base/executor");
const { HelpExecutor } = require("../execution/commands/help-executor");
const { TranscriptExecutor } = require("../execution/commands/transcript-executor");
const {
  OneActionFromDispatchExecutor,
} = require("../execution/actions/one/base/one-action-from-dispatch-executor");
const { PutAllExecutor, TakeAllFromExecutor } = require("../execution/actions/two/all-container-executor");
const { StepsExecutor } = require("../execution/base/steps-executor");
const executorFactory = require("../execution/base/executor-factory");
const { MessageExecutor } = require("../execution/base/message-executor");
const { isDarkHere } = require("../../game/darkness");
const story = require("../../game/story");
const { splitCommands } = require("./command-line");
const conversation = require("./conversation");
const knowledge = require("./knowledge");
const { ALL, createMe, createName, createSpecialName, findAnswers, findNameable } = require("./names");
const { getUnknownWordsMessage } = require("./unknown-words");
const { OBJECT_PARTICLE, WordMap } = require("./word-mapping");

class TokenizeResults {
  toBeConfirmed = false;
  words = [];
  ambiguousWords = [];
  stopWords = [];
  unknownTokens = [];
  // the words of all kinds except the ignored ones, in the order of the input. The unknown ones are { text, isUnknown }
  sequence = [];

  add(word) {
    if (word.type == WordType.stop_word) {
      this.stopWords.push(word);
      return;
    }
    (word.CanonicalId ? this.words : this.ambiguousWords).push(word);
    this.sequence.push(word);
  }

  addUnknown(text) {
    this.unknownTokens.push(text);
    this.sequence.push({ text, isUnknown: true });
    this.toBeConfirmed = true;
  }
}

class AsciiTokenizer {
  /** @param {Function} [isKnown] - The words which do not pass this test are unknown, as if the story did not have them */
  static tokenize(str, isKnown = () => true) {
    const find = (...tokens) => Word.findKnownByTokens(isKnown, ...tokens);
    let results = new TokenizeResults();
    let inputTokens = AsciiTokenizer.splitCommas(str).split(" ");
    const maxLength = Math.max(1, ...Word.findAll().map(({ text }) => text?.split(" ").length ?? 0));
    for (let i = 0; i < inputTokens.length; i++) {
      let word;
      if (AsciiTokenizer.isInteger(inputTokens[i])) {
        word = Word.create({
          text: inputTokens[i],
          type: WordType.number,
        });
        word.setCanonical(word);
      } else {
        // the longest name comes first: "garden door" before "garden"
        let length = Math.min(inputTokens.length - i, maxLength);
        while (length > 0 && !(word = find(...inputTokens.slice(i, i + length)))) length--;
        i += Math.max(length, 1) - 1;
      }
      if (word != null) {
        results.add(word);
      } else {
        results.addUnknown(inputTokens[i]);
      }
    }

    return results;
  }

  /** The commas become tokens, unless they are in a name of the story */
  static splitCommas(str) {
    const text = str.toLowerCase();
    const isInName = Word.findAll().some((word) => word.text?.includes(",") && text.includes(word.text.toLowerCase()));
    return isInName ? str : str.replace(/\s*,\s*/g, " , ").trim();
  }

  static isInteger(str) {
    try {
      let n = parseInt(str);
      return n > 0;
    } catch (e) {
      return false;
    }
  }
}

/**
 * Japanese is written without spaces: the input is split by looking for the known words in it.
 * Spaces and punctuation are accepted anywhere, and ignored.
 */
class JapaneseTokenizer {
  /** @param {Function} [isKnown] - As in AsciiTokenizer */
  static tokenize(str, isKnown = () => true) {
    const input = this._normalize(str);
    const vocabulary = this._vocabulary(isKnown);
    const tokens = this._split(input, vocabulary, 0, new Set()) ?? this._splitWithUnknowns(input, vocabulary);

    const results = new TokenizeResults();
    for (const { text, word, isNumber } of tokens) {
      if (isNumber) {
        const number = Word.create({ text, type: WordType.number });
        number.setCanonical(number);
        results.add(number);
      } else if (word == null) {
        results.addUnknown(text);
      } else {
        results.add(word);
      }
    }
    return results;
  }

  /** Full-width letters, digits and spaces become ASCII, half-width katakana become full-width */
  static _normalize(str) {
    return str.normalize("NFKC").trim();
  }

  /** Known words, longest first */
  static _vocabulary(isKnown) {
    return Word.findAll()
      .filter((word) => word.text && word.type != WordType.number && isKnown(word))
      .map((word) => ({ text: this._normalize(word.text), word }))
      .sort((a, b) => b.text.length - a.text.length);
  }

  static _isIgnored(char) {
    return /[\s、。!?]/.test(char);
  }

  /** All the tokens which can start at a position, longest first. The exact ones come before those in another case */
  static _candidates(input, vocabulary, position) {
    const isAlphanumeric = (char) => char !== undefined && /[A-Za-z0-9]/.test(char);
    // words in Latin letters are separated as usual: "i" is not a word in "tin"
    const isWhole = (text) => {
      const end = position + text.length;
      return !(
        (isAlphanumeric(input[position - 1]) && isAlphanumeric(input[position])) ||
        (isAlphanumeric(input[end - 1]) && isAlphanumeric(input[end]))
      );
    };
    const typed = (text) => input.substring(position, position + text.length);
    const isExact = ({ text }) => typed(text) === text;
    const candidates = vocabulary
      .filter(({ text }) => typed(text).toLowerCase() === text.toLowerCase() && isWhole(text))
      .sort((a, b) => b.text.length - a.text.length || isExact(b) - isExact(a));
    const number = /^\d+/.exec(input.substring(position))?.[0];
    if (number && parseInt(number) > 0 && isWhole(number)) candidates.push({ text: number, isNumber: true });
    return candidates;
  }

  /** Splits the whole input in known words, or returns null. Dead ends are remembered in failures. */
  static _split(input, vocabulary, position, failures) {
    while (position < input.length && this._isIgnored(input[position])) position++;
    if (position == input.length) return [];
    if (failures.has(position)) return null;
    for (const candidate of this._candidates(input, vocabulary, position)) {
      const rest = this._split(input, vocabulary, position + candidate.text.length, failures);
      if (rest != null) return [candidate, ...rest];
    }
    failures.add(position);
    return null;
  }

  /** Splits an input which contains something unknown, in order to tell the player what it is */
  static _splitWithUnknowns(input, vocabulary) {
    const tokens = [];
    let unknown = "";
    const flush = () => {
      if (unknown) tokens.push({ text: unknown });
      unknown = "";
    };
    let position = 0;
    while (position < input.length) {
      if (this._isIgnored(input[position])) {
        flush();
        position++;
        continue;
      }
      const candidate = this._candidates(input, vocabulary, position).find(({ text }) => {
        // a single hiragana is more likely a part of an unknown word than a particle, unless it follows
        // something else: と in とけい, but not in 時計と. を is only used as a particle.
        if (!/^[ぁ-ん]$/.test(text) || text == "を") return true;
        return unknown ? !/[ぁ-ん]$/.test(unknown) : tokens.length > 0;
      });
      if (candidate) {
        flush();
        tokens.push(candidate);
        position += candidate.text.length;
      } else {
        unknown += input[position++];
      }
    }
    flush();
    return tokens;
  }
}

// 箱から: see one-action-from-take.js
const SOURCE_PARTICLE = "から";

// 鍵とランプ: と between two names
const LIST_PARTICLE = "と";

// 5枚, and also in 5枚のコイン: what follows a number, which the game ignores
const COUNTER = /^[枚個本つ匹冊円杯]?の?$/;

/** Words with a meaning of their own, unless the story has a word with the same text. In lower case */
const SPECIAL_WORDS = {
  [ParseLocale.ASCII]: {
    again: ["again", "g"],
    all: ["all", "everything"],
    and: ["and", ","],
    help: ["help", "?"],
    it: ["it", "them"],
    me: ["me", "myself"],
    one: ["one"],
    transcript: ["transcript"],
  },
  // but what is already known is usually just omitted in Japanese: see _addObject
  [ParseLocale.JAPANESE]: {
    again: ["もう一度", "もういちど"],
    all: ["全部", "ぜんぶ", "すべて", "全て"],
    and: [], // see _addJapaneseList
    help: ["ヘルプ", "へるぷ", "使い方", "つかいかた", "遊び方", "あそびかた", "help", "?"],
    it: ["それ"],
    me: ["自分", "私", "わたし"],
    one: [],
    transcript: ["トランスクリプト", "transcript"],
  },
};

// how an answer to a question can start: "I mean the big one". Only here, because "mean" can also be a part of a name
const ANSWER_START = /^i\s+(mean|meant)\s+/i;

const isSpecial = (kind, text) =>
  i18n._p_(SPECIAL_WORDS)[kind].includes(text.normalize("NFKC").trim().toLowerCase()) &&
  Word.findByTokens(text) == null;

/** Whether a text is "me". The older stories can have it as a synonym of the main character, which means the same */
const isMe = (text, hero) => {
  const normalized = text.normalize("NFKC").trim().toLowerCase();
  if (!i18n._p_(SPECIAL_WORDS).me.includes(normalized)) return false;
  const name = Character.getCanonicalName(hero);
  return Word.findAll()
    .filter((word) => word.text?.toLowerCase() === normalized)
    .every((word) => isOnlyCharacter(word) && word.getCanonical()?.text === name);
};
const isOnlyCharacter = (word) => getKinds(word).join() === WordEntityType.character;

const isQuantity = (word) => word?.type == WordType.number || Boolean(word?.isAll);
const toQuantity = (word) => (word.isAll ? ALL : Number.parseInt(word.text));
const isName = (word) => word?.type == WordType.name;
const isActionVerb = (word) => [WordType._1_action, WordType._2_action].includes(word?.type);
const createList = (names) => Object.assign(Object.create(names[0]), { names });
const isOtherParticle = (word) => word?.type == WordType.particle && word.text != OBJECT_PARTICLE;
const isNameOrIt = (word) => word != null && (word.type == WordType.name || Boolean(word.isIt));
const withQuantity = (name, quantity = null) => Object.assign(name, { quantity });

module.exports = class InputParser {
  static tokenizer = {
    [ParseLocale.ASCII]: AsciiTokenizer,
    [ParseLocale.JAPANESE]: JapaneseTokenizer,
  };

  /** The commands of a line which the player typed: see command-line.js */
  static split(line) {
    const isCommand = (text) => ["again", "help", "transcript"].some((kind) => isSpecial(kind, text));
    return splitCommands(line, (word) => knowledge.knows(word), isCommand);
  }

  /** Returns the executor of an input, or null if it is not a sentence */
  static parse(terminal, str) {
    conversation.isAnswer = false;
    const subject = story.getMainCharacter();
    const seen = findNameable(subject).map(({ entity }) => entity);
    knowledge.see(isDarkHere() ? seen : [subject.getLocation(), ...seen]);

    if (isSpecial("again", str)) {
      return conversation.lastExecutor ?? new MessageExecutor(terminal, "nothing_to_repeat");
    }

    if (isSpecial("help", str)) return new HelpExecutor(terminal);
    if (isSpecial("transcript", str)) return new TranscriptExecutor(terminal);

    const { question } = conversation;
    const executor = InputParser._parseCommand(terminal, str);
    // a command comes before an answer: "north" is a direction, even if one of the things is the north door
    const isCommand = executor instanceof DispatchExecutor || executor instanceof StepsExecutor;
    if (question?.isAmount && !isCommand) {
      const quantity = InputParser._getQuantity(str);
      if (quantity) {
        question.name.quantity = quantity;
        conversation.isAnswer = true;
        return question.executor;
      }
    }
    const answers = question && !isCommand ? findAnswers(question, InputParser._getAnswer(str)) : [];
    if (answers.length === 0) {
      if (isCommand) conversation.lastExecutor = executor;
      return executor;
    }
    // if the answer is not enough, the same question is asked again
    if (answers.length === 1) question.name.chosen = answers[0].entity;
    conversation.isAnswer = true;
    return question.executor;
  }

  /** The answer to "how many?": a number, ALL, or null */
  static _getQuantity(str) {
    const text = str.normalize("NFKC").trim();
    if (isSpecial("all", text.replace(/を$/, ""))) return ALL;
    if (isSpecial("one", text)) return 1;
    return Number.parseInt(/\d+/.exec(text)?.[0]) || null;
  }

  /** What is left of the answer to a question without the ignored words */
  static _getAnswer(str) {
    if (i18n.isJapanese)
      return str
        .normalize("NFKC")
        .replace(/[\s、。!?]/g, "")
        .replace(/(を|(のこと)?です|のこと)$/, "");
    const isIgnored = (token) => isSpecial("one", token) || Word.findByTokens(token)?.type == WordType.stop_word;
    return str
      .trim()
      .replace(ANSWER_START, "")
      .split(/\s+/)
      .filter((token) => token && !isIgnored(token));
  }

  static _parseCommand(terminal, str) {
    const tokenizer = i18n._p_(InputParser.tokenizer);
    const isKnown = (word) => knowledge.knows(word);
    let results = tokenizer.tokenize(str, isKnown);
    // "I" is ignored in "I take the key", but alone it can only be the command "i"
    if (results.sequence.length == 0) results = tokenizer.tokenize(str.toLowerCase(), isKnown);

    let words = InputParser._resolveNames(results.sequence);
    words = i18n.isJapanese ? InputParser._addJapaneseQuantity(words) : InputParser._addQuantity(words);
    if (i18n.isJapanese) {
      words = InputParser._addVerb(words);
      if (InputParser._isWithoutObject(words)) return new AskObjectExecutor(terminal, words[2], words.slice(0, 2));
      words = InputParser._addObject(words);
      if (!words) return new AskObjectExecutor(terminal, results.sequence[0]);
    }
    if (words.some(({ isUnknown }) => isUnknown)) {
      const message = getUnknownWordsMessage(words, conversation.question != null);
      return (
        DrinkBeerExecutor.create(terminal, str, results.stopWords) ??
        executorFactory.getUnknownTokensExecutor(terminal, message)
      );
    }
    if (words.some(({ isIt }) => isIt)) {
      const { referent } = conversation;
      if (!referent) return new MessageExecutor(terminal, "unknown_referent", words.find(({ isIt }) => isIt).text);
      words = words.map((word) => (word.isIt ? withQuantity(createName(referent.name, referent.entity), word.quantity) : word));
    }
    words = i18n.isJapanese ? InputParser._addJapaneseList(words) : InputParser._addList(words);
    // "and" somewhere else
    if (words.some(({ isAnd }) => isAnd)) return null;
    const ambiguousWord = words.find((word) => !word.isAll && word.getCanonical() == null);
    if (ambiguousWord) return executorFactory.getAmbiguousTokenExecutor(terminal, ambiguousWord.text);
    if (words.some(({ isAll }) => isAll)) return InputParser._parseAll(terminal, words);
    if (words.some(({ names }) => names)) return InputParser._parseList(terminal, words, results.toBeConfirmed);
    return executorFactory.get(terminal, new WordMap(words), results.toBeConfirmed);
  }

  /** "key and lamp", after the verb, becomes only one name with the list of all of them in `names` */
  static _addList(words) {
    if (!isActionVerb(words[0]) || !isName(words[1]) || !words[2]?.isAnd) return words;
    const names = [words[1]];
    let end = 2;
    while (words[end]?.isAnd) {
      // "key, and lamp"
      while (words[end]?.isAnd) end++;
      if (!isName(words[end])) return words;
      names.push(words[end++]);
    }
    return [words[0], createList(names), ...words.slice(end)];
  }

  /**
   * The same for 鍵とランプを取る, and also 鍵、ランプを取る, whose comma is ignored by the tokenizer. In 商人と鍵を交換する, where there
   * is no other name, と is the particle of the merchant
   */
  static _addJapaneseList(words) {
    const verb = words.at(-1);
    const end = words.findIndex((word, i) => word.text == OBJECT_PARTICLE && isName(words[i - 1]));
    if (!isActionVerb(verb) || end < 0) return words;
    const names = [words[end - 1]];
    let start = end - 1;
    while (start > 0) {
      const index = words[start - 1].text == LIST_PARTICLE ? start - 2 : start - 1;
      if (!isName(words[index])) break;
      names.unshift(words[index]);
      start = index;
    }
    const others = [...words.slice(0, start), ...words.slice(end)];
    const isMissingOne = verb.type == WordType._2_action && !others.some(isName);
    if (names.length == 1 || isMissingOne) return words;
    return [...words.slice(0, start), createList(names), ...words.slice(end)];
  }

  /** A command for each name of a list */
  static _parseList(terminal, words, toBeConfirmed) {
    const { names } = words.find((word) => word.names);
    const executors = names.map((name) =>
      // a new array for each one, because the word map changes it
      executorFactory.get(terminal, new WordMap(words.map((word) => (word.names ? name : word))), toBeConfirmed),
    );
    return executors.every(Boolean) ? new ListActionExecutor(terminal, executors) : null;
  }

  /** "5 coins" and "all coins" become only one name, with its quantity */
  static _addQuantity(words) {
    // a command has numbers of its own
    if (words[0]?.type == WordType.command) return words;
    return words.flatMap((word, i) => {
      if (isQuantity(word) && isNameOrIt(words[i + 1])) return [];
      return isNameOrIt(word) && isQuantity(words[i - 1]) ? [withQuantity(word, toQuantity(words[i - 1]))] : [word];
    });
  }

  /** The same for コインを5枚取る, 5枚のコインを取る and コインを全部取る: the quantity can also be between を and the verb */
  static _addJapaneseQuantity(words) {
    if (words[0]?.type == WordType.command) return words;
    const result = [...words];
    for (let i = result.length - 1; i >= 0; i--) {
      if (!isQuantity(result[i])) continue;
      const isCounter = result[i + 1]?.isUnknown && COUNTER.test(result[i + 1].text);
      const length = isCounter ? 2 : 1;
      // in 全部箱に入れる, "all" is not about the box
      const isAlone = result[i].isAll && isOtherParticle(result[i + length + 1]);
      const isAfter = result[i - 1]?.text == OBJECT_PARTICLE && isNameOrIt(result[i - 2]);
      const index = isNameOrIt(result[i + length]) && !isAlone ? i + length : isAfter ? i - 2 : -1;
      if (index < 0) continue;
      result[index] = withQuantity(result[index], toQuantity(result[i]));
      result.splice(i, length);
    }
    return result;
  }

  /** Replaces the names with those of names.js, and marks the special words */
  static _resolveNames(sequence) {
    const hero = story.getMainCharacter();
    return sequence.map((word) => {
      if (isMe(word.text, hero)) return createMe(word.text, hero);
      if (word.isUnknown) {
        if (isSpecial("it", word.text)) return { text: word.text, isIt: true };
        if (isSpecial("all", word.text)) return { text: word.text, isAll: true };
        if (isSpecial("and", word.text)) return { text: word.text, isAnd: true };
        return word;
      }
      if (word.type != WordType.name) return word;
      return word.CanonicalId ? createName(word) : createSpecialName(word.text);
    });
  }

  /** 箱から取る, which does not say what to take: it is not about the box */
  static _isWithoutObject(words) {
    if (words.length != 3 || words.some(({ isUnknown }) => isUnknown)) return false;
    const [name, particle, verb] = words;
    const isName = name.type == WordType.name || name.isIt;
    return isName && particle.text == SOURCE_PARTICLE && verb.type == WordType._1_action && verb.getCanonical()?.text == "take";
  }

  /** The answer to 何を？, such as 鍵を, completes the verb which was typed before */
  static _addVerb(words) {
    const { verb, source } = conversation.question ?? {};
    const [name, particle, ...others] = words;
    const isObject = (name?.type == WordType.name || name?.isIt) && others.length == 0;
    if (!verb || !isObject || (particle && particle.text != OBJECT_PARTICLE)) return words;
    conversation.isAnswer = true;
    return [...source, name, Word.findByText(OBJECT_PARTICLE), verb];
  }

  /** A verb alone, such as 取る, is about the last thing of which one spoke. Returns null if there is none */
  static _addObject(words) {
    if (words.length != 1 || words[0].type != WordType._1_action) return words;
    const { referent } = conversation;
    if (!referent) return null;
    return [createName(referent.name, referent.entity), Word.findByText(OBJECT_PARTICLE), words[0]];
  }

  /**
   * "take all", "take all from chest" and "put all in chest". Also 全部を取る or 全部取る, 箱から全部取る and 箱に全部入れる, where
   * "all" and the container can be in any order
   */
  static _parseAll(terminal, words) {
    const isParticle = ({ type }) => type == WordType.particle;
    const main = words.filter((word) => !isParticle(word) && word.type != WordType.preposition);
    const verb = i18n.isJapanese ? main.at(-1) : main[0];
    const others = main.filter((word) => word !== verb);
    const name = others.find(({ type }) => type == WordType.name);
    const isSentence = others.length === (name ? 2 : 1) && others.some(({ isAll }) => isAll);
    if (!isSentence || ![WordType._1_action, WordType._2_action].includes(verb.type)) return null;

    if (!name) {
      const hasOnlyAll = !words.some(({ type }) => type == WordType.preposition);
      if (!hasOnlyAll || verb.type != WordType._1_action) return null;
      if (!AllActionExecutor.accepts(verb)) return new MessageExecutor(terminal, "not_with_all");
      return new AllActionExecutor(terminal, verb);
    }

    const index = words.indexOf(name);
    const link = words[i18n.isJapanese ? index + 1 : index - 1];
    if (i18n.isJapanese ? !link || !isParticle(link) : words.length != 4 || words[2] !== link) return null;
    if (verb.type == WordType._1_action) {
      if (!OneActionFromDispatchExecutor.acceptsWords(verb, link)) return null;
      return new TakeAllFromExecutor(terminal, verb, link, name);
    }
    if (verb.getCanonical().text !== "put") return new MessageExecutor(terminal, "not_with_all");
    return new PutAllExecutor(terminal, verb, link, name);
  }
};
