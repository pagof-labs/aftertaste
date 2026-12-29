// What is in a package of the game without the builder. It is created by scripts/package-game.js, and by the builder: see
// builder/core/web-package.js

export const GAME_BUNDLES = ["main-bundle.js", "game-bundle.js"];

// Besides the page and its bundles. A new file used by the game must be added here. No folders: a page cannot list their files
export const GAME_FILES = [
  "LICENSE",
  "resources/brew/reserved.json",
  "web/common/debug-controls.css",
  "web/game/css/app.css",
  "web/game/css/fonts/PixelifySans-OFL.txt",
  "web/game/css/fonts/PixelifySans-Regular.ttf",
  "web/game/css/fonts/PressStart2P-OFL.txt",
  "web/game/css/fonts/PressStart2P-Regular.ttf",
  "web/game/css/fonts/VT323-OFL.txt",
  "web/game/css/fonts/VT323-Regular.ttf",
  "web/game/images/marble-logo.webp",
  "web/game/images/monitor_overlay.png",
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

export const PACKAGED_STORY = "story.zip";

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
 * @param {boolean} hasStory - Whether the package has a story, which starts by itself
 * @returns {string} The page of the package
 */
export function createGamePage(indexHtml, hasStory) {
  const html = replaceOnce(indexHtml, BUILDER_BUTTON, "");
  return hasStory ? replaceOnce(html, LOAD_BUTTON, PLAY_BUTTON) : html;
}
