// The themes which the author creates, as lists of { name, colors }, and the files which contain them. Nothing here is saved
import {
  MAX_THEME_NAME,
  THEMES,
  THEME_PARTS,
  isColor,
  normalizeOwnTheme,
} from "../../../aftertaste/brew/engine/utils/story-style.js";

const FILE_TYPE = "aftertaste-themes";
const FILE_VERSION = 1;

/** The parts of a theme as the author sees them */
export const COLOR_GROUPS = Object.freeze({
  "Page and frame": ["page", "frame", "background"],
  Texts: ["text", "description", "pages", "highlight", "success", "error"],
  "Status line": ["statusBackground", "statusText"],
  Pictures: ["pictureBackground", "pictureLines"],
});

export const isSameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const hasSameColors = (a, b) => Object.keys(THEME_PARTS).every((part) => a.colors[part] === b.colors[part]);

export const findTheme = (themes, name) => themes.find((theme) => isSameName(theme.name, name)) ?? null;

/** Tells two themes apart also if they have the same name: one can be in the browser, and the other in the story */
export const getThemeKey = ({ name, colors }) =>
  JSON.stringify([name, ...Object.keys(THEME_PARTS).map((part) => colors[part])]);

/** What is wrong with the name of a theme of the author, or "". It must be different from those of the others */
export function getNameError(name, others = []) {
  if (!name.trim()) return "a theme must have a name";
  if (name.trim().length > MAX_THEME_NAME) return `the name of a theme can have ${MAX_THEME_NAME} characters at most`;
  if (Object.values(THEMES).some(({ label }) => isSameName(label, name)))
    return `"${name.trim()}" is a ready-made theme`;
  if (findTheme(others, name)) return `there is already a theme called "${name.trim()}"`;
  return "";
}

/** A name for a copy of a theme, which no other one has */
export function getCopyName(name, themes) {
  const copy = `${name.slice(0, MAX_THEME_NAME - 10).trim()} copy`;
  let result = copy;
  for (let i = 2; findTheme(themes, result); i++) result = `${copy} ${i}`;
  return result;
}

/** The themes in alphabetical order, after adding some of them or replacing those with the same names */
export const mergeThemes = (themes, added) =>
  [...themes.filter(({ name }) => !findTheme(added, name)), ...added].sort((a, b) => a.name.localeCompare(b.name));

export const createThemeFile = (themes) =>
  `${JSON.stringify({ type: FILE_TYPE, version: FILE_VERSION, themes }, null, 2)}\n`;

/**
 * Reads the text of a file. If anything is wrong the whole file is refused
 * @returns {Array<{ name: string, colors: Object<string, string> }>}
 */
export function parseThemeFile(text) {
  let content;
  try {
    content = JSON.parse(text);
  } catch {
    throw new Error("the file has no themes");
  }
  if (content?.type !== FILE_TYPE || !Array.isArray(content.themes)) throw new Error("the file has no themes");
  if (content.version !== FILE_VERSION) throw new Error("the file needs a newer version of Aftertaste");
  const themes = [];
  for (const item of content.themes) {
    const name = typeof item?.name === "string" ? item.name : "";
    const error = getNameError(name);
    if (error) throw new Error(error);
    const wrong = Object.keys(THEME_PARTS).find((part) => !isColor(item.colors?.[part]));
    if (wrong) throw new Error(`the color "${THEME_PARTS[wrong]}" of the theme "${name}" is missing or wrong`);
    if (findTheme(themes, name)) throw new Error(`the file has two themes called "${name}"`);
    themes.push(normalizeOwnTheme(item));
  }
  if (themes.length === 0) throw new Error("the file has no themes");
  return themes;
}
