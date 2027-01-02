// What is in a package of the game without the builder. It is created by scripts/package-game.js, and by the builder: see
// builder/core/web-package.js

import JSZip from "jszip";
import { DEFAULT_FONT, FONTS, normalizeStyle, resolveStyle } from "../../aftertaste/brew/engine/utils/story-style.js";
import { toStyleAttribute } from "./game-style.js";

// Besides the page, its bundles and the fonts. A new file used by the game must be added here. No folders: a page cannot list
// their files
const COMMON_FILES = [
  "LICENSE",
  "resources/brew/reserved.json",
  "web/common/debug-controls.css",
  "web/common/fonts.css",
  "web/game/css/app.css",
  "web/game/images/marble-logo.webp",
  "web/vendor/bootstrap/LICENSE",
  "web/vendor/bootstrap/bootstrap.bundle.min.js",
  "web/vendor/bootstrap/bootstrap.min.css",
  "web/vendor/bootstrap-icons/LICENSE",
  "web/vendor/bootstrap-icons/bootstrap-icons.min.css",
  "web/vendor/bootstrap-icons/fonts/bootstrap-icons.woff",
  "web/vendor/bootstrap-icons/fonts/bootstrap-icons.woff2",
  "web/vendor/jquery/LICENSE.txt",
  "web/vendor/jquery/jquery.min.js",
];

/**
 * @typedef {Object} PackagedStory
 * @property {Object} style - See story-style.js in the engine
 * @property {boolean} hasSvg - Whether it has SVG images
 */

/**
 * Reads what decides the files of its package
 * @param {ArrayBuffer|Uint8Array} data - The zip of a story, which must be valid
 * @returns {Promise<PackagedStory>}
 */
export async function readPackagedStory(data) {
  const zip = await JSZip.loadAsync(data);
  const [file] = zip.file(/^[^/]+\/story\.json$/);
  const { style } = JSON.parse(await file.async("string"));
  return { style: normalizeStyle(style), hasSvg: zip.file(/^[^/]+\/images\/.*\.svg$/).length > 0 };
}

/**
 * What a package needs besides its page and its story
 * @param {PackagedStory|null} story - Without one the player can load any story, so there is everything
 * @returns {{ bundles: string[], files: string[] }} The names of the bundles as in scripts/build.js, and the paths of the files
 */
export function getGameFiles(story) {
  const fonts = story ? [FONTS[story.style.font ?? DEFAULT_FONT]] : Object.values(FONTS);
  const drawsSvg = !story || (story.hasSvg && resolveStyle(story.style).isPixelated);
  return {
    bundles: ["main", "game", ...(drawsSvg ? ["svg"] : [])],
    files: [...COMMON_FILES, ...fonts.flatMap(({ files = [] }) => files)],
  };
}

export const PACKAGED_STORY = "story.zip";

const HTML_TAG = '<html lang="en">';
const LOAD_BUTTON = '<input id="uploadPlayButton" type="button" value="Load story from .zip file..." />';
const BUILDER_BUTTON = '<input id="openBuilderButton" type="button" value="Open the builder" />';
// the game starts the story of this button by itself: see web/game/app.js
const PLAY_BUTTON = `<input id="playStoryButton" type="button" value="Play again" data-story="${PACKAGED_STORY}" />`;

function replaceOnce(html, text, replacement) {
  if (html.split(text).length !== 2) throw new Error(`index.html must contain this once: ${text}`);
  return html.replace(text, replacement);
}

/**
 * @param {string} indexHtml - The contents of index.html
 * @param {PackagedStory|null} story - The one of the package, which starts by itself
 * @returns {string} The page of the package
 */
export function createGamePage(indexHtml, story) {
  const html = replaceOnce(indexHtml, BUILDER_BUTTON, "");
  if (!story) return html;
  // also before the story is loaded and after its end: the default font may not be in the package
  const styled = replaceOnce(html, HTML_TAG, `<html lang="en" style="${toStyleAttribute(story.style)}">`);
  return replaceOnce(styled, LOAD_BUTTON, PLAY_BUTTON);
}
