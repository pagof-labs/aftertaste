# Style of the story: font, theme and images

Status: all the steps done on 2027-01-02.

## Context

Every game looks the same today: VT323, fixed colours in `web/game/css/app.css`, and images which can only be SVG, redrawn by the
engine with pixels. The backlog entry "Style settings and raster images" asks to let the author choose, and to keep out of a
published game what it does not use.

Decided with the user:

- **Preferences** are the author's defaults for *new* stories, like `builder.chance-max`. The story stores its style, and all players see it.
  The game page gets no settings.
- **Theme**: ready-made themes, and each colour can be changed. Live preview.
- **Images**: an option of the story, either *pixelated SVG* (as today) or *as they are* (PNG, JPG, GIF, WebP and SVG, shown by the browser).
- **SVG renderer**: a separate bundle, left out of the web bundle if the story does not need it.

What the exploration found, and the plan must handle:

- `show-picture` (raster) exists but never worked: it sends a path inside the zip, and the page's `.html()` would delete the canvas in `#picture`.
- `getStatusImageName` always ends with `.svg`, so the name of an image cannot say its type.
- The intro header, the separator and "THE END" are built for 124 fixed-width characters: they break with any other font.
- The pixelated renderer turns black lines to `#d0d0d0` on a black canvas: both must follow the theme.
- Pixelify Sans and Press Start 2P are packaged but never used. They become choices of the font.
- Sizes: pixel fonts 317 KB, renderer 36 KB of the 371 KB of the engine.

## Data: the optional node `style` of `story.json`

`{ font?, theme?, colors?: { [part]: "#rrggbb" }, images?: "original" }`. What is missing is the default (VT323, theme
`aftertaste`, no changed colours, pixelated SVG), so the existing stories stay as they are and `FILE_FORMAT` does not change.

New `aftertaste/brew/engine/utils/story-style.js`, shared by worker and page, on the model of `status-line.js`:

- `FONTS`: `{ id, label, family, size, lineHeight, files? }`. VT323, Pixelify Sans, Press Start 2P, serif, sans-serif, monospace,
  Georgia, Times, Arial, Verdana, Trebuchet, Courier. Each has its own size, because 20px is small for VT323 and huge for Press
  Start 2P. System fonts end with a generic family, for devices without them.
- `THEME_PARTS`: page, frame, background, statusBackground, statusText, text, description, story (pages of text), highlight, success,
  error, pictureBackground, pictureLines.
- `THEMES`: Aftertaste (exactly the colours of today), Paper, Green phosphor, Amber, Blue, High contrast. Later also Kawaii and Candy Bars,
  in pastel pink and azure, and Ultraviolet, Grape and Raspberry, light on dark as Blue.
- `normalizeStyle(value)`: only what is valid and not a default; anything wrong is the same as missing.
- `resolveStyle(style)`: the full font, all the colours, `isPixelated`.

Stories can come from anyone: only ids of the tables and `#rrggbb` are accepted, never CSS.

## Steps (one commit each, every one works by itself)

### 1. Style in the engine and in the game

- **Engine**: add `style` next to `statusLine` / `chanceMax` in `story.js` (field, `clear`, `getInfo`, `saveInfo`), `story-save-info.js`,
  `adb-loader.js`, `getState` of `history.js`, and `update-story-descriptor` and `create-new-story` of `story-handlers.js`. Replace it, never change it.
- **IPC**: new message `story-style`, sent by a `showStyle()` of `terminal-base.js`, first in `TerminalView.onOpen` and with `null` in
  `onClose` (`core/ui/view.js`). Add it to `main-worker.js`.
- **Page**: new `web/common/game-style.js` with `toCssVariables(style)`. `web/game/app.js` sets them on `body`, and `null` removes them.
- **CSS**: `app.css` uses the variables for every colour, font, size and line height, and for `scrollbar-color`. Defaults are on `:root`. The
  prompt input fills the row instead of 800px. `#live` keeps its own font and colours: it belongs to the debugger.
- **Fixed-width lines**: header, separator and "THE END" get the class `fixed-width`, which uses a monospace sized for 124 columns unless
  the font is VT323. Their texts do not change, so neither does the transcript.
- **Fonts**: move the `@font-face` rules to `web/common/fonts.css`, loaded by both pages and added to `GAME_FILES`.

### 2. Style in the builder

- `GameStyleFields.svelte`: font, theme, and one `<input type="color">` for each part with a reset. Changing theme keeps the changed colours,
  which are marked, and a button goes back to those of the theme.
- `GamePreview.svelte`: a small game (page, frame, status line, picture, one line for each kind of text, prompt) made with
  `toCssVariables`. It uses the title of the story and follows the unsaved edits.
- `EditStoryModal.svelte`: a `FormSection` "Style" with both, in a `FormSections`. `style` joins `saved` and `toData`.
  `StatusLineFields` uses the theme's colours in its own preview.
- **Preferences**: `builder.game-font` and `builder.game-theme` in `builder-preferences-init-service.js`. A preference can have `options`,
  shown as a select by `PreferencesModal.svelte`, with the same preview below. `newStory` in `app.js` passes them to `create-new-story`.

### 3. Images as they are

- `image-names.js`: `getStatusImageName` returns the name without extension, and the table of extensions and MIME types moves here from
  `story-zip.js`. An image is found by trying each extension (`file-finders.js`, `readImage`). Files in the zip keep their real one.
- `story-zip.js` `changeImages`: a move keeps the extension of each file; `set-image` takes it from the data URL, and refuses other types.
  Before writing a name, remove its other extensions, or swapping a PNG with an SVG would leave both.
- `printLocationImage`: draws with pixels only an SVG of a story with pixelated images; otherwise sends a data URL with `show-picture`.
- `index.html` gets an `<img>` next to the canvas, which are shown one at a time. It fits 800x450 with `object-fit: contain`, and is
  `pixelated` if it is enlarged, so that small pixel art stays sharp. SVG files are only ever in an `<img>`, where scripts do not run.
- **Theme**: the canvas is cleared to transparent over `pictureBackground`, and `colorMap` uses `pictureLines` for black.
- **Builder**: "Images" in the Style section. `EditLocationStatus.svelte` accepts `.svg` or all the types according to it, and the download has the
  real extension. The black-to-white filter is only for pixelated SVG; the background of the thumbnails follows the theme.
- If a story with raster images goes back to pixelated SVG, those images are still shown as they are, and the form says how many. Nothing is lost
  or refused.

### 4. Only what is used in the packages

- New bundle `svg-bundle.js`, entry `aftertaste/svg-renderer.js`, which puts `rasterize` on `globalThis`. `pixel-batch.js` stays in the engine.
  `brew/ui/svg-renderer/load-renderer.js` loads it with `importScripts` at the first drawing. If it fails, log it and go on without picture:
  a command must not fail for this.
- Add it to `BUNDLES` of `build.js`, `build-svg` of `package.json`, `package-all.js`, the route in `tests/web/fixtures.js`, and an
  `importScripts` in `tests/helper.cjs`.
- `game-package.js`: `readPackagedStory(zip)` returns the style and the names of the images; `getGameFiles(story)` returns bundles and
  files. Without a story: everything, because any story can be loaded. With one: only the files of its font with their licence, and
  `svg-bundle.js` only if images are pixelated and there is an SVG. Both `package-game.js` and `web-package.js` use it.
- `createGamePage` also writes the variables of the story on `<html>`: the page then has the right font before the story is
  loaded and after its end, and never asks for a font which is not there.

### 5. Documentation

`README.md` (style, images, publishing, file format, table of the bundles), `CLAUDE.md` (the node `style`, the new bundle, `getGameFiles`),
`CHANGELOG.md` under Unreleased with each commit, this plan in `docs/plans/style.md`, and the entry removed from `BACKLOG.md`, which has uncommitted changes of
the user.

## Changed later: the themes of the author

The colours are no longer changed in the form of the story, and `style` has no `colors`: a story only chooses a font and a "color
theme". "Manage themes", in the form of the story and in the preferences, opens a large panel over them, where the author duplicates a
theme, changes its name and its colours, deletes, exports and imports. Its preview can have any font, which is not saved.

The themes are in the local storage, and the story has a copy in `ownTheme` instead of `theme`, so that it never changes with them and
works in any browser.

## Left out

Settings for the player, a field for the font size, fonts uploaded by the author, style of single locations, and the start page (marble logo), which
belongs to the software.

## Verification

Only the new tests, and the existing ones whose subject changes (image names without extension in `changes` and `stories`, the
"not an SVG is refused" case in `images.spec.js`, `package.spec.js`). Not the whole suites.

- **Engine**, new `tests/style.test.cjs`: wrong values are ignored; defaults are not saved; save, load, undo and redo; `story-style` is sent
  before the first text and `null` at the end; texts of every theme except Aftertaste have a contrast of at least 4.5 with their background.
- **Engine**, images: set, rename, swap of a PNG and an SVG, replacement with another type, inheritance, `noImage`, dark location; a
  pixelated story sends pixels and the other a data URL; a renderer which cannot be loaded does not stop the command.
- **Web**, new `tests/web/style.spec.js`: theme and colour survive saving and reopening; the preview follows the edits; the preferences apply to
  a new story and not to the open one; the game has the computed colours and font; a PNG then an SVG in the same game are both visible.
- **Packages**: Georgia + original images has no font and no `svg-bundle.js`; the default story has VT323 and the bundle; without
  a story there is everything. `missing` stays empty in each case, also after the end of the game.
- **By eye** on `http://localhost:5500` after `nvm use && npm run build`: an old story looks exactly as before; then Press Start 2P, Georgia and a light
  theme, checking intro header, separator, status line, prompt and "THE END", and `test_ja.zip` with a system font.
