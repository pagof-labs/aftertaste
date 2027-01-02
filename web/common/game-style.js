// The style of a story as the variables of the CSS of the game: see app.css
import { DEFAULT_FONT, FONTS, SYSTEM_MONOSPACE, resolveStyle } from "../../aftertaste/brew/engine/utils/story-style.js";

const toKebabCase = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/**
 * @param {Object} [style] - Of a story. What is wrong or missing has the default value
 * @returns {Object<string, string>} The values of the variables by name
 */
export function toCssVariables(style) {
  const { font, colors } = resolveStyle(style);
  // the lines which are drawn with characters, such as the separators, have 124 columns: only the default font is made for them
  const isFixed = font === FONTS[DEFAULT_FONT];
  return {
    "--game-font": font.family,
    "--game-font-size": `${font.size}px`,
    "--game-line-height": `${font.lineHeight}px`,
    "--game-fixed-font": isFixed ? font.family : SYSTEM_MONOSPACE,
    "--game-fixed-font-size": isFixed ? `${font.size}px` : "13px",
    ...Object.fromEntries(Object.entries(colors).map(([part, color]) => [`--game-${toKebabCase(part)}`, color])),
  };
}

/** The variables for a `style` attribute. The quotes are single ones, because the attribute has the double ones */
export const toStyleAttribute = (style) =>
  Object.entries(toCssVariables(style))
    .map(([name, value]) => `${name}: ${value.replaceAll('"', "'")}`)
    .join("; ");
