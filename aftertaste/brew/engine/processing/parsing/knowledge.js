/**
 * The names which the player knows. The others are not understood, as if the story had no such words: otherwise the reply
 * would reveal that something exists.
 *
 * A name is known after its entity was visible where the main character is, or after the story mentioned it in a text.
 * A word can name entities of more than one kind, and the player knows it separately for each of them.
 * The state has the texts of the words and not the ids, because it is in the saved games.
 */
const { i18n } = require("../../../../core/i18n");
const { Character } = require("../../adb/entities/character");
const { Word, WordEntityType, WordType } = require("../../adb/entities/word");
const { getKinds } = require("../../adb/word-kinds");

const normalize = (text) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

/** Whether a text contains a word, and not only as a part of another one */
function mentions(text, wordText) {
  const [where, what] = [normalize(text), normalize(wordText)];
  if (!what) return false;
  // Japanese has no spaces: only the words in Latin letters are separated
  const letter = i18n.isJapanese ? /[a-z0-9]/ : /[\p{L}\p{M}\p{N}]/u;
  const isInside = (a, b) => letter.test(a ?? "") && letter.test(b ?? "");
  for (let start = where.indexOf(what); start >= 0; start = where.indexOf(what, start + 1)) {
    const end = start + what.length;
    if (!isInside(where[start - 1], where[start]) && !isInside(where[end - 1], where[end])) return true;
  }
  return false;
}

/** The synonyms of a name have the same key. An ambiguous word of the old stories, without a canonical one, has its own */
const keyOf = (word, kind) => `${kind}:${normalize((word.getCanonical() ?? word).text)}`;

/** The kinds of a name, or NO_KIND for a word which names nothing yet */
const NO_KIND = "none";
const kindsOf = (word) => {
  const kinds = getKinds(word);
  return kinds.length > 0 ? kinds : [NO_KIND];
};

/** Not the reserved ones, such as "thing", which only the command "dump" uses */
const isNameOfStory = (word) => word.type === WordType.name && !word.reserved && Boolean(word.text);

class Knowledge {
  // the keys of the names whose entities were seen or mentioned
  names = new Set();
  // those of the characters whose real name is known too: before, the player may know only "the guard"
  revealed = new Set();
  // for the games saved before this existed: nobody knows what their player has seen
  isEverythingKnown = false;

  clear() {
    this.names = new Set();
    this.revealed = new Set();
    this.isEverythingKnown = false;
  }

  /** What to keep in a saved game */
  save() {
    if (this.isEverythingKnown) return undefined;
    return { names: [...this.names], revealed: [...this.revealed] };
  }

  /** @param {Object} [saved] - The result of `save`. The older saved games have none */
  load(saved) {
    this.clear();
    this.isEverythingKnown = !saved;
    this.names = new Set(saved?.names);
    this.revealed = new Set(saved?.revealed);
  }

  /** The player sees these entities */
  see(entities) {
    for (const entity of entities) {
      const text = entity.constructor.getCanonicalName(entity);
      const kind = entity.constructor.name.toLowerCase();
      const word = text && Word.findNameWord(text, kind);
      if (!word) continue;
      this.names.add(keyOf(word, kind));
      if (entity instanceof Character && mentions(entity.getReference(), text)) this.revealed.add(keyOf(word, kind));
    }
  }

  /** The player reads a text of the story */
  read(text) {
    if (!text) return;
    for (const word of Word.findAll()) {
      if (!isNameOfStory(word) || !mentions(text, word.text)) continue;
      // "you see the rose" is about the flower, if the player does not know yet that there is also a character called Rose
      const known = kindsOf(word).filter((kind) => this.names.has(keyOf(word, kind)));
      for (const kind of known.length > 0 ? known : kindsOf(word)) {
        const key = keyOf(word, kind);
        this.names.add(key);
        if (this._isRealName(word, kind)) this.revealed.add(key);
      }
    }
  }

  /** Whether the player can use a word. Those which are not names are always known */
  knows(word) {
    return kindsOf(word).some((kind) => this.knowsAs(word, kind));
  }

  /** Whether the player can use a word for an entity of this kind */
  knowsAs(word, kind) {
    if (this.isEverythingKnown || !isNameOfStory(word)) return true;
    const key = keyOf(word, kind);
    if (!word.getCanonical()) {
      // it means all the names which end with it: see createSpecialName in names.js
      const ending = ` ${normalize(word.text)}`;
      return this.names.has(key) || [...this.names].some((name) => name.endsWith(ending));
    }
    if (!this.names.has(key)) return false;
    if (this.revealed.has(key) || !this._isRealName(word, kind)) return true;
    // the author can call the character in another way, until its status changes
    const canonical = word.getCanonical();
    const reference = Character.findByCanonical(canonical)?.getReference();
    return !reference || mentions(reference, canonical.text);
  }

  /** Whether a word tells the name of a character: "john", but also "john the guard" */
  _isRealName(word, kind) {
    const canonical = word.getCanonical();
    return kind === WordEntityType.character && canonical != null && mentions(word.text, canonical.text);
  }
}

module.exports = new Knowledge();
