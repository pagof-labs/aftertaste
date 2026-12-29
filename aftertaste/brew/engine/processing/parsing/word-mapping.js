const { ParseLocale, i18n } = require("../../../../core/i18n");
const { WordType } = require("../../adb/entities/word");

const OBJECT_PARTICLE = "を";

class AbstractWordMapper {
  words;

  constructor(words) {
    this.words = words;
  }

  getWords() {
    return this.words;
  }
}

class AsciiWordMapper extends AbstractWordMapper {
  constructor(words) {
    super(words);
  }

  getVerb() {
    return this.words[0];
  }

  getComplement() {
    return this.words[1];
  }

  getComplementParticle() {
    return null;
  }

  getPreposition() {
    return this.words[2];
  }

  getSupplement() {
    return this.words[3];
  }

  getSupplementParticle() {
    return null;
  }
}

class JapaneseWordMapper extends AbstractWordMapper {
  constructor(words) {
    super(words);
    // commands are typed as in English: the command, then its arguments
    if (words[0]?.type == WordType.command) return;
    this.words.reverse();
    // the verb comes last, but its two complements can be in any order: を marks the first one
    if (words.length == 5 && !this._isObjectParticle(words[1]) && this._isObjectParticle(words[3])) {
      const [verb, particle1, name1, particle2, name2] = words;
      this.words = [verb, particle2, name2, particle1, name1];
    }
  }

  _isObjectParticle(word) {
    return word.type == WordType.particle && word.getCanonical().text == OBJECT_PARTICLE;
  }

  getVerb() {
    return this.words[0];
  }

  getComplement() {
    return this.words[2];
  }

  getComplementParticle() {
    return this.words[1];
  }

  /** The particle of the supplement plays the role of a preposition: 鍵で, "with the key" */
  getPreposition() {
    return this.getSupplementParticle();
  }

  getSupplement() {
    return this.words[4];
  }

  getSupplementParticle() {
    return this.words[3];
  }
}

class WordMap {
  static mapperClass = {
    [ParseLocale.ASCII]: AsciiWordMapper,
    [ParseLocale.JAPANESE]: JapaneseWordMapper,
  };

  mapper;

  constructor(words) {
    this.mapper = new (i18n._p_(WordMap.mapperClass))(words);
  }

  getVerb() {
    return this.mapper.getVerb();
  }

  getComplement() {
    return this.mapper.getComplement();
  }

  getComplementParticle() {
    return this.mapper.getComplementParticle();
  }

  getPreposition() {
    return this.mapper.getPreposition();
  }

  getSupplement() {
    return this.mapper.getSupplement();
  }

  getSupplementParticle() {
    return this.mapper.getSupplementParticle();
  }

  getWords() {
    return this.mapper.getWords();
  }
}

exports.OBJECT_PARTICLE = OBJECT_PARTICLE;
exports.WordMap = WordMap;
