const enTranslations = require("./translations/en.json");
const jaTranslations = require("./translations/ja.json");

const DEFAULT_LOCALE = "ascii";

const ParseLocale = Object.freeze({
  ASCII: "ASCII",
  JAPANESE: "JAPANESE",
});

const CombinedLocale = Object.freeze({
  ascii: { parse: ParseLocale.ASCII, lang: "en" },
  japanese: { parse: ParseLocale.JAPANESE, lang: "ja" },
});

const translations = Object.freeze({ en: enTranslations, ja: jaTranslations });

class I18n {
  locale;
  parseLocale;
  loadedLanguage;

  constructor() {
    this.locale = "en";
    this.parseLocale = ParseLocale.ASCII;
    this.loadedLanguage = enTranslations;
  }

  set locale(locale) {
    this.locale = locale;
  }

  set parseLocale(parseLocale) {
    this.parseLocale = parseLocale;
  }

  /** Accepts the locale names used in stories ("ascii", "japanese"); anything else falls back to the default */
  set combinedLocale(combinedLocale) {
    let combined = CombinedLocale[combinedLocale];
    if (!combined) {
      console.warn(`Unknown locale "${combinedLocale}", using "${DEFAULT_LOCALE}"`);
      combined = CombinedLocale[DEFAULT_LOCALE];
    }
    this.locale = combined.lang;
    this.parseLocale = combined.parse;
    this.loadedLanguage = translations[combined.lang];
  }

  get isJapanese() {
    return this.parseLocale === ParseLocale.JAPANESE;
  }

  __(phrase, ...params) {
    let translation = this.loadedLanguage[phrase] ?? enTranslations[phrase];
    if (translation !== undefined) {
      let ret = translation.slice();
      for (let i in params) ret = ret.replaceAll(`{${i}}`, params[i]);
      return ret;
    }
    return phrase;
  }

  _p_(parseLocalized) {
    return parseLocalized[this.parseLocale];
  }
}

exports.i18n = new I18n();

exports.ParseLocale = ParseLocale;
exports.DEFAULT_LOCALE = DEFAULT_LOCALE;
