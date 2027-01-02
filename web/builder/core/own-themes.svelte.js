import { DEFAULT_THEME, THEMES, normalizeOwnTheme } from "../../../aftertaste/brew/engine/utils/story-style.js";
import { webLog, LogLevel } from "../../../aftertaste/brew/engine/utils/log.js";
import * as preferences from "../../common/preferences.js";
import { findTheme, getNameError, mergeThemes } from "./theme-files.js";

const STORAGE_KEY = "aftertaste-themes";
const PREFERENCE = "builder.game-theme";
// how the preference refers to a theme of the author, whose name could be the id of a ready-made one
const OWN_PREFIX = "own:";

function read() {
  try {
    const themes = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(themes) ? themes.map(normalizeOwnTheme).filter(Boolean) : [];
  } catch (error) {
    webLog(LogLevel.ERROR, "Failed to read the themes:", error);
    return [];
  }
}

/**
 * The themes created by the author, which are in the browser as the preferences. The stories have copies of them, so they do not
 * change with them. The methods throw if the browser cannot save
 */
class OwnThemes {
  #list = $state.raw(read());

  constructor() {
    // changed in another tab
    window.addEventListener("storage", ({ key }) => {
      if (key === STORAGE_KEY || key === null) this.#list = read();
    });
  }

  /** @returns {Array<{ name: string, colors: Object<string, string> }>} In alphabetical order. Never change them */
  get list() {
    return this.#list;
  }

  #save(change) {
    const themes = change(read()); // not the list, which another tab can have just changed
    localStorage.setItem(STORAGE_KEY, JSON.stringify(themes));
    this.#list = themes;
  }

  /** Adds some themes, which replace those with the same names */
  add(...themes) {
    for (const { name } of themes) {
      const error = getNameError(name);
      if (error) throw new Error(error);
    }
    const preferred = this.#findPreferred(preferences.get(PREFERENCE));
    this.#save((saved) => mergeThemes(saved, themes.map(normalizeOwnTheme)));
    // the new name can have other capital letters
    const replaced = preferred && findTheme(themes, preferred.name);
    if (replaced) preferences.set(PREFERENCE, this.toPreference(normalizeOwnTheme(replaced)));
  }

  /** Changes the name and the colors of a theme, and returns it as it was saved */
  update(name, theme) {
    const updated = normalizeOwnTheme(theme);
    const isPreferred = this.#isPreferred(name);
    this.#save((saved) => {
      const old = findTheme(saved, name);
      if (!old) throw new Error(`the theme "${name}" does not exist any more`);
      const others = saved.filter((other) => other !== old);
      const error = getNameError(theme.name, others);
      if (error) throw new Error(error);
      return mergeThemes(others, [updated]);
    });
    if (isPreferred) preferences.set(PREFERENCE, this.toPreference(updated));
    return updated;
  }

  delete(name) {
    const isPreferred = this.#isPreferred(name);
    this.#save((saved) => saved.filter((theme) => theme !== findTheme(saved, name)));
    if (isPreferred) preferences.set(PREFERENCE, DEFAULT_THEME);
  }

  #isPreferred = (name) => this.#findPreferred(preferences.get(PREFERENCE)) === findTheme(this.#list, name);

  #findPreferred(value) {
    if (typeof value !== "string" || !value.startsWith(OWN_PREFIX)) return undefined;
    return findTheme(this.#list, value.slice(OWN_PREFIX.length)) ?? undefined;
  }

  /** The value of the preference for a theme of the author, or for a ready-made one if it is an id */
  toPreference = (theme) => (typeof theme === "string" ? theme : OWN_PREFIX + theme.name);

  /** The choices for the preference: [{ value, label }] */
  get options() {
    return [
      ...Object.entries(THEMES).map(([value, { label }]) => ({ value, label })),
      ...this.#list.map((theme) => ({ value: this.toPreference(theme), label: theme.name })),
    ];
  }

  isPreferenceValid(value) {
    return (typeof value === "string" && Object.hasOwn(THEMES, value)) || this.#findPreferred(value) !== undefined;
  }

  /** The part of a style with the theme of the preference: see story-style.js */
  toStyle(value) {
    const ownTheme = this.#findPreferred(value);
    return ownTheme ? { ownTheme } : { theme: value };
  }
}

export const ownThemes = new OwnThemes();
