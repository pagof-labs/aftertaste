const { i18n } = require("../../../../core/i18n");
const { Word, WordType } = require("../../adb/entities/word");
const { RESERVED_WORDS_URL } = require("./engine-words");

function loadWordList(section, type, reserved = false) {
  if (section) {
    for (let word of section) {
      loadWord(word, type, reserved);
    }
  }
}

function loadWord(wItem, type, reserved = false) {
  if (wItem != null && Word.findByText(wItem.text) == null) {
    let words = [];
    let word = Word.create({
      text: wItem.text,
      type: type,
      reserved: reserved,
    });
    word.setCanonical(word);
    words.push(word);

    if (wItem.synonyms != null) {
      for (let synonym of wItem.synonyms) {
        const existingSynonym = Word.findByText(synonym);
        if (existingSynonym == null) {
          let synWord = Word.create({
            text: synonym,
            type: type,
            reserved: reserved,
          });
          synWord.setCanonical(word);
          words.push(synWord);
        } else if (existingSynonym.reserved) {
          // it has more than one meaning. A word of the author stays as it is
          existingSynonym.setCanonical(null);
        }
      }
    }

    if (wItem.complement)
      for (let w of words) {
        w.update({ complementPosition: wItem.complement });
      }

    if (wItem.supplement)
      for (let w of words) {
        w.update({ supplementPosition: wItem.supplement });
      }

    if (wItem.reserved)
      for (let w of words) {
        w.update({ reserved: wItem.reserved });
      }
  }
}

/** Adds synonyms to words which are already loaded, copying everything else from them */
function loadAliases(section) {
  for (const { of, synonyms } of section ?? []) {
    const canonical = Word.findByText(of);
    if (canonical == null) throw new Error(`Alias of an unknown word: ${of}`);
    for (const text of synonyms) {
      if (Word.findByText(text) != null) continue;
      const word = Word.create({
        text,
        type: canonical.type,
        complementPosition: canonical.complementPosition,
        supplementPosition: canonical.supplementPosition,
        reserved: canonical.reserved,
        protected: canonical.protected,
      });
      word.setCanonical(canonical);
    }
  }
}

function loadWordSections(sections, reserved = false) {
  loadAliases(sections.aliases);
  loadWordList(sections.commands, WordType.command, reserved);
  loadWordList(sections.directionActions, WordType._d_action, reserved);
  loadWordList(sections.directions, WordType.direction, reserved);
  loadWordList(sections.names, WordType.name, reserved);
  loadWordList(sections.oneActions, WordType._1_action, reserved);
  loadWordList(sections.particles, WordType.particle, reserved);
  loadWordList(sections.prepositions, WordType.preposition, reserved);
  loadWordList(sections.stopWords, WordType.stop_word, reserved);
  loadWordList(sections.twoActions, WordType._2_action, reserved);
  loadWordList(sections.zeroActions, WordType._0_action, reserved);
}

/** Only some words of the sections, with their synonyms and aliases */
const pickWords = (sections, texts) =>
  Object.fromEntries(
    Object.entries(sections).map(([name, items]) => [name, items.filter(({ text, of }) => texts.includes(text ?? of))]),
  );

/** The words shared by all the stories. The builder copies them into each new story. */
class ReservedWords {
  constructor() {
    this.words = null;
  }

  /** Can be called again, after the file has been changed */
  async init() {
    const response = await fetch(RESERVED_WORDS_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Failed to fetch ${RESERVED_WORDS_URL}: ${response.status} ${response.statusText}`);
    }
    this.words = await response.json();
  }

  /** Adds the reserved words for the current locale to the ADB. Words which already exist are left alone. */
  load() {
    this._load((sections) => sections);
  }

  /**
   * Adds only some of them, which a story of an older version may not have. Not all the missing ones: their synonyms could be
   * words which the author uses for something else. Those which exist do not get new aliases, for the same reason
   * @param {string[]} texts
   */
  loadOnly(texts) {
    const missing = texts.filter((text) => Word.findByText(text) == null);
    this._load((sections) => pickWords(sections, missing));
  }

  _load(pick) {
    loadWordSections(pick(this.words.english), true);
    // the Japanese words are aliases of the English ones
    if (i18n.isJapanese) loadWordSections(pick(this.words.japanese), true);
  }
}

module.exports = new ReservedWords();
