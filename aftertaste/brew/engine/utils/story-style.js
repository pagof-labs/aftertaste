// How a story looks in the game: its font, its colors and its images. Shared by the worker and the page.
// Stories can come from anyone, so they only have ids of these tables and colors as #rrggbb, never CSS

const FONT_FOLDER = "web/game/css/fonts/";
const SYSTEM_MONOSPACE = '"Courier New", Courier, monospace';

/**
 * - `family`: for the CSS. The fonts which are not in the game depend on the device, so they end with a generic one
 * - `size` and `lineHeight`: in pixels. The fonts look larger or smaller than each other at the same size
 * - `files`: the font and its license, if they are in the game
 */
const FONTS = Object.freeze({
  vt323: {
    label: "VT323 (pixels)",
    family: '"VT323", verdana, arial, sans-serif',
    size: 20,
    lineHeight: 20,
    files: [`${FONT_FOLDER}VT323-OFL.txt`, `${FONT_FOLDER}VT323-Regular.ttf`],
  },
  "pixelify-sans": {
    label: "Pixelify Sans (pixels)",
    family: '"Pixelify Sans", verdana, arial, sans-serif',
    size: 18,
    lineHeight: 22,
    files: [`${FONT_FOLDER}PixelifySans-OFL.txt`, `${FONT_FOLDER}PixelifySans-Regular.ttf`],
  },
  "press-start": {
    label: "Press Start 2P (pixels)",
    family: '"Press Start 2P", monospace',
    size: 12,
    lineHeight: 20,
    files: [`${FONT_FOLDER}PressStart2P-OFL.txt`, `${FONT_FOLDER}PressStart2P-Regular.ttf`],
  },
  serif: { label: "Serif", family: "serif", size: 18, lineHeight: 24 },
  "sans-serif": { label: "Sans serif", family: "sans-serif", size: 16, lineHeight: 23 },
  monospace: { label: "Monospace", family: "monospace", size: 15, lineHeight: 21 },
  georgia: { label: "Georgia", family: "Georgia, serif", size: 17, lineHeight: 24 },
  times: { label: "Times New Roman", family: '"Times New Roman", Times, serif', size: 18, lineHeight: 24 },
  arial: { label: "Arial", family: "Arial, Helvetica, sans-serif", size: 16, lineHeight: 23 },
  verdana: { label: "Verdana", family: "Verdana, Geneva, sans-serif", size: 15, lineHeight: 23 },
  trebuchet: { label: "Trebuchet MS", family: '"Trebuchet MS", sans-serif', size: 16, lineHeight: 23 },
  courier: { label: "Courier New", family: SYSTEM_MONOSPACE, size: 16, lineHeight: 21 },
});

/** The colors of a theme, with what the author reads */
const THEME_PARTS = Object.freeze({
  page: "Page",
  frame: "Frame",
  background: "Background",
  text: "Normal text",
  description: "Descriptions",
  pages: "Intro, transitions, finales",
  highlight: "Highlighted text",
  success: "Success",
  error: "Error",
  statusBackground: "Status line",
  statusText: "Status line text",
  pictureBackground: "Picture background",
  pictureLines: "Black lines of pictures",
});

// the keys are in the order of THEME_PARTS
const createTheme = (label, ...colors) => ({
  label,
  colors: Object.freeze(Object.fromEntries(Object.keys(THEME_PARTS).map((part, i) => [part, colors[i]]))),
});

// prettier-ignore
const THEMES = Object.freeze({
  // the same colors are in app.css of the game
  aftertaste: createTheme("Aftertaste",
    "#000000", "#909090", "#101010", "#b0b0b0", "#3b7ddc", "#efcd8d", "#e0e0e0", "#006400", "#8b0000",
    "#b0b0b0", "#101010", "#000000", "#d0d0d0"),
  paper: createTheme("Paper",
    "#d8cfbb", "#a89878", "#f7f1e3", "#3a342a", "#1f4e79", "#6b3f12", "#000000", "#1f6b2c", "#a01c1c",
    "#4a4234", "#f7f1e3", "#f7f1e3", "#3a342a"),
  green: createTheme("Green phosphor",
    "#000000", "#1c3a22", "#041208", "#2fc957", "#5cf285", "#a6f7bb", "#dcffe5", "#5cf285", "#ffb454",
    "#2fc957", "#041208", "#041208", "#5cf285"),
  amber: createTheme("Amber",
    "#000000", "#4a3210", "#140c02", "#d98e1f", "#ffb640", "#ffd48a", "#fff0d2", "#d6d152", "#ff8266",
    "#d98e1f", "#140c02", "#140c02", "#ffb640"),
  blue: createTheme("Blue",
    "#20165c", "#8f86f0", "#2d2283", "#b3acff", "#ffffff", "#ffe98a", "#9ff3ff", "#9df08d", "#ffaaa0",
    "#b3acff", "#20165c", "#20165c", "#b3acff"),
  ultraviolet: createTheme("Ultraviolet",
    "#2f0f66", "#a97cf5", "#481f94", "#d0b5ff", "#ffffff", "#ffe98a", "#9ff3ff", "#9df08d", "#ffb0a6",
    "#d0b5ff", "#2f0f66", "#2f0f66", "#d0b5ff"),
  grape: createTheme("Grape",
    "#3f0f52", "#d07cf0", "#601c7a", "#ebb3ff", "#ffffff", "#ffe98a", "#9ff3ff", "#a5f29a", "#ffb5a3",
    "#ebb3ff", "#3f0f52", "#3f0f52", "#ebb3ff"),
  raspberry: createTheme("Raspberry",
    "#4d0d35", "#f27dbd", "#741a50", "#ffb0da", "#ffffff", "#ffe98a", "#a8f0ff", "#a5f29a", "#ffbf9a",
    "#ffb0da", "#4d0d35", "#4d0d35", "#ffb0da"),
  kawaii: createTheme("Kawaii",
    "#ffd6e7", "#f7a8c9", "#fff5fa", "#6b4a5e", "#b0306f", "#7546ab", "#4a1f3a", "#1f7355", "#b81c2c",
    "#dcc6f7", "#45205e", "#e8f5ff", "#c94f8a"),
  candy: createTheme("Candy Bars",
    "#bfe3fb", "#ffb3d1", "#eef8ff", "#3d5573", "#1a659f", "#a82f73", "#1c2f4a", "#1c6e53", "#b81c3c",
    "#8fcdf5", "#173a5c", "#fff0f6", "#3f86c4"),
  contrast: createTheme("High contrast",
    "#000000", "#808080", "#000000", "#ffffff", "#7fd4ff", "#ffff66", "#ffffff", "#66ff66", "#ff9a9a",
    "#ffffff", "#000000", "#000000", "#ffffff"),
});

const DEFAULT_FONT = "vt323";
const DEFAULT_THEME = "aftertaste";

const isColor = (value) => typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
const isIn = (table, id) => typeof id === "string" && Object.hasOwn(table, id);

const MAX_THEME_NAME = 60;

/**
 * A theme created by an author. The story has a copy of it, with all the colors, so that it does not depend on the browser of
 * the author. A wrong color is the one of the default theme
 * @returns {{ name: string, colors: Object<string, string> }|null} Null if it has no valid name or no colors
 */
function normalizeOwnTheme(value) {
  const name = typeof value?.name === "string" ? value.name.trim() : "";
  if (!name || name.length > MAX_THEME_NAME || !value.colors || typeof value.colors !== "object") return null;
  const getColor = (part) =>
    isColor(value.colors[part]) ? value.colors[part].toLowerCase() : THEMES[DEFAULT_THEME].colors[part];
  return { name, colors: Object.fromEntries(Object.keys(THEME_PARTS).map((part) => [part, getColor(part)])) };
}

/**
 * Only what is different from the default. A wrong value is the same as a missing one
 * @returns {{ font?: string, theme?: string, ownTheme?: Object, images?: "original" }}
 */
function normalizeStyle(value) {
  const style = {};
  if (isIn(FONTS, value?.font) && value.font !== DEFAULT_FONT) style.font = value.font;
  // it replaces the ready-made one
  const ownTheme = normalizeOwnTheme(value?.ownTheme);
  if (ownTheme) style.ownTheme = ownTheme;
  else if (isIn(THEMES, value?.theme) && value.theme !== DEFAULT_THEME) style.theme = value.theme;
  // the images are shown as they are, instead of drawing with pixels those which are SVG
  if (value?.images === "original") style.images = value.images;
  return style;
}

/** All that a style means, with the default values. The style can be wrong or missing */
function resolveStyle(value) {
  const { font = DEFAULT_FONT, theme = DEFAULT_THEME, ownTheme, images } = normalizeStyle(value);
  const { colors } = ownTheme ?? THEMES[theme];
  return { font: FONTS[font], colors, isPixelated: images !== "original" };
}

exports.FONTS = FONTS;
exports.THEMES = THEMES;
exports.THEME_PARTS = THEME_PARTS;
exports.DEFAULT_FONT = DEFAULT_FONT;
exports.DEFAULT_THEME = DEFAULT_THEME;
exports.SYSTEM_MONOSPACE = SYSTEM_MONOSPACE;
exports.MAX_THEME_NAME = MAX_THEME_NAME;
exports.isColor = isColor;
exports.normalizeOwnTheme = normalizeOwnTheme;
exports.normalizeStyle = normalizeStyle;
exports.resolveStyle = resolveStyle;
