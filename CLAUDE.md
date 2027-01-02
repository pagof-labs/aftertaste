# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Aftertaste is a text-parser adventure game engine plus a graphical story editor. It runs entirely in the browser with no server: state lives in memory, in files the user saves or loads, or in local storage.

- **Game**: `index.html` loads `game-bundle.js` (source `web/game/app.js`)
- **Builder**: `builder.html` loads `builder-bundle.js` (source `web/builder/app.js`), which contains the Svelte components of `web/builder/web-components/` too
- **Engine**: `main-bundle.js` (source `aftertaste/main.js`), run as a Web Worker by both pages
- **SVG renderer**: `svg-bundle.js` (source `aftertaste/svg-renderer.js`), which the worker loads with `loadRenderer` the first time that it
  draws an image. The packages of the stories which do not need it do not have it: never `require` the renderer in the engine

`README.md` describes the game model (things, locations, characters, statuses, 0/1/2-actions).

## Commands

**The project needs Node 24, and the default of the shell is an older version: you MUST start every terminal command which uses `node`, `npm` or `npx` with `nvm use &&`**, e.g. `nvm use && npm test`. Doing it once is not enough: each call of the Bash tool, also in the background, starts a new shell with the default version. `nvm use` reads the version from `.nvmrc`: do not source `nvm.sh` or pass a version.

```bash
# Fresh clone: bundles are gitignored
npm install
npm run build

npm run watch           # development (same as ./start-dev.sh): builds each bundle again when its sources change
npm run build-main      # engine worker; also build-svg, build-game, build-builder
```

- `npm test` runs the engine tests in `tests/` with Node's test runner. `tests/helper.cjs` starts the worker code in the same process, and `page.invoke` talks to it as the page does. Use its `playStory` to open a story in the game, and `editStory` to change the `story.json` of a zip. It turns the pauses off, because the header of each story would take more than one second: a test about them enables them with `set-pauses`. There is no linter. Formatting is Prettier with a print width of 120.
- **When you add a feature with its tests, run ONLY the new tests, not the existing suites.** `npm version` runs both suites; otherwise run a whole suite (`npm test`, `npm run test:web`, `npm run coverage`) only when the user asks. Select the new tests by file and name:
  - Engine: `nvm use && node --test --test-name-pattern="<name>" tests/<file>.test.cjs`
  - Web: `nvm use && npx playwright test tests/web/<file>.spec.js -g "<name>"`
- **The tests use only the `test*.zip` stories** of `resources/brew/stories/`, or a new story (`create-new-story`). The others are private stories, ignored by git, which can change at any time: never commit or name them, never use them in a test, and do not run the tests because one of them changed. If a test needs something which no `test*.zip` story has, add it to the most suitable one.
- `npm run test:web` tests both pages in Chromium with Playwright (`tests/web/*.spec.js`); `npm run test:web:ui` opens its interactive mode, and `npm run test:web:report` the last report. The browser is installed once with `npx playwright install chromium`.
  - The tests use the bundles as they are: build them first, unless `npm run watch` is running. They use the server on port 5500, and start one only if there is none.
  - Import `test` from `tests/web/fixtures.js`: it has the actions of the user (`game`, `builder`), and makes a test fail if a page has an uncaught error or shows a dialog which was not announced with `dialogs.expect(/message/, answer)`.
  - What the author writes is checked in the form opened again after saving. Play the story only for what the engine tests cannot see, such as the page of the game or the debugger. Do not leave screenshots which no check uses.
  - Keep the output in `node_modules/.cache/playwright`: anywhere else, Live Server reloads the open pages at each run.
- `npm run coverage` runs both suites and measures what they execute, merged; the report is in `node_modules/.cache/coverage/report`. It builds its own bundles, so it does not touch those in the root. It fails if a test fails, or if the total is below the `THRESHOLDS` of `scripts/coverage.js`.
- GitHub runs the build and `npm run coverage` only when the workflow is started by hand (`.github/workflows/tests.yml`; the trigger on the tags is commented out), and keeps the reports if they fail.
- Serve the repo root over HTTP. The launch config expects `http://localhost:5500` (VS Code Live Server). The paths are relative to the pages, so that a packaged game works in any folder: never use root-absolute ones. The engine fails to start without `resources/brew/reserved.json`.
- Test in the browser on `http://localhost:5500`, using the server that is already running. Do not switch to `127.0.0.1` or start a second server to protect the story open in the builder: stories are always loaded from a file and nothing is autosaved, so after a reload (Live Server reloads the open pages whenever files change) the builder starts empty and the zip must be loaded again. If the open story has changes which are not in a zip, the builder asks before it is closed, reloaded or replaced (`core/unsaved-changes.svelte.js`): the dialog of `beforeunload` can block browser automation.
- `npm run package-game [-- story.zip]` creates `dist/game/` and its zip `dist/game.zip`, the game without the builder (`scripts/package-game.js`). A new file which `index.html`, its CSS or the engine loads must be added to `COMMON_FILES` of `web/common/game-package.js`, which has files and not folders. `getGameFiles` adds the bundles and the fonts: with a story, only those which its style needs. "Download web bundle" of the builder (`web/builder/core/web-package.js`) creates the same files at the root of a zip, taking them from the site. With a story, the page has `#playStoryButton` instead of the button which loads a file, and `web/game/app.js` starts it.
- `npm run package-all` creates `dist/all/` and its zip `dist/all.zip`, with the game and the builder (`scripts/package-all.js`). A new file which `builder.html`, its CSS or its components load must be added to its `FILES`; those of the game are taken from `getGameFiles`.
- `scripts/build.js` runs one Vite build for each bundle, and fails if any of them fails. Watch mode does not minify and adds source maps. Minifying keeps the names of the classes (`keepNames`), which the engine reads, e.g. to find executors and in savegames.
- The bundles run in the browser without polyfills for Node: do not use `Buffer`, `process` or built-in modules such as `path`.

## Architecture

### Two threads joined by IPC

The engine (`aftertaste/`) runs in the worker and has no DOM access. The UI (`web/`) runs on the page. They talk only by messages on named channels:

- `web/main/main-worker.js` creates the worker and exposes `mainAPI`, the full list of calls in both directions. `invoke` returns a response; `send` and `on` do not.
- `aftertaste/core/ipc/` is the transport. Handlers live in `aftertaste/core/ui/ipc-handlers/` and are registered from `core/ui/controller.js`. `tests/channels.test.cjs` checks that both sides use the same channels.
- Register the handlers which read or change the open story with `onStory` (`ipc-handlers/story-queue.js`) instead of `ipcMain.on`: they run one at a time.
- Whatever changes the open story must do it inside `runChange` (`ipc-handlers/history.js`), as `saveChanges` does: it restores the
  story after a failure, and records the step for undo and redo, which are refused in the live mode. Values such as
  `story.locationPositions` are shared by the steps: replace them, never change them.
- An `invoke` rejects if its handler throws or does not exist, so callers must catch. Handlers report a failure only by throwing, never with a value such as `{ success: false }`. An error in the listener of a `send` is only logged.
- Loading a story is atomic: if it fails, the story loaded before stays open in the worker, and the page must keep showing it. The files of the open story are in `brew/engine/archiving/story-files.js`, which replaces them all at once.
- The texts sent to the terminal are plain, never HTML: use `\n` and `\u00a0`. Stories can come from anyone, so the page must not insert their texts with `.html()`.
- Zips cross as `ArrayBuffer`. The images of the open story are only in its zip in memory: change them with the `set-image` operation of `save-changes`. They are named after the location and the status (`brew/engine/utils/image-names.js`), and are renamed with them. Those names have no extension, which depends on the type of the file: find the files with `findImageFile`.
- "Play" in the builder passes the story to the game's tab through IndexedDB (`web/common/play-transfer.js`).
- "Debug" does the same, and keeps the two tabs connected with `web/common/live-link.js` (see "Live mode").
- Code which runs after an input of the player goes through `runPlayerAction` (`core/ui/service-injection.js`), which gives the prompt back if it throws.

### ADB, the in-memory database

`aftertaste/adb/` is a small ORM-like store. Entities in `aftertaste/brew/engine/adb/entities/` declare columns and relations, and decorators add their methods.

- `belongsTo(X)` generates `getX()`/`setX()` and an `XId` field, with an index of the foreign key that `hasMany` getters and `findAllByField` read. Change relations with the setter or with `update({ XId })`; never assign `row.XId`, which leaves the index wrong.
- The indexes are saved in the story files, but `ADB.rebuildIndexes()` computes them again after loading, because older files contain wrong ones.
- `aftertaste-adb.js` holds the entity registry used by `getEntityRepo`, `fetch-entities` and `adbClearAll`. A new entity must be added there. Files saved before a table existed get it empty when they are loaded.
- Consequence entities are named by grammar. `ThingOnCharacter` is a 1-action on a thing affecting a character; `ThingThingOnLocation` is a 2-action (thing with thing) affecting a location. `ZeroLocationOnCharacter` is a 0-action (a verb used alone) which a status of a location has, affecting a character: these have a `Status` instead of a `ComplementStatus`, and are created together in `zero-action-consequences.js`.
- Entities using `ADBDeltableEntityDecorator` record changes in `core/deltas.js`. Savegames (`.save`) contain only those deltas plus stats, replayed over a freshly loaded story. New mutable game state therefore needs `toDelta`/`applyDelta`.

### Story format

A story zip has exactly one root folder, containing `adb.type`, `story.json` and `images/`. `story.json` is a dump of the ADB: `core/ui/zip-loader.js` checks it, `archiving/story-files.js` keeps it as text, and `archiving/loader/adb-loaders/adb-loader.js` turns it back into entities when the story is loaded or restarted. The builder always saves this format; the old YAML one (`can.type`) is no longer supported.

`format` is the version of the files, in `story.json` and in the savegames: `FILE_FORMAT` of `game/story-save-info.js`. Files with another version are refused, and nothing is converted while loading: if you change the format, increase it and convert all the stories and the savegames once with a script.

`folderExpansion` is an optional node of `story.json`, next to `db`: `{ [folder path]: boolean }`, with `__others__` for "other entities". It says which folders are expanded in the builder, and a missing one is expanded. The builder keeps no other copy: it changes them with the `set-folder-expansion` operation of `save-changes`, also when a folder is moved.

`locationPositions` is another optional node: `{ [location id]: { x, y, layer, isLoose? } }`, where the locations are on the map of the builder, in units of its grid. `entities/location-layout.js` places those which have no position next to the ones they are connected to, at the end of each `save-changes` and when the builder loads a story. A location with a position never moves by itself, unless it is `isLoose`: placed without connections, and not moved by the user. Dragging uses the `set-location-positions` operation, and the menu of a location `move-location-to-layer`.

`statusLine` is another optional node: `{ left?, center?, right? }`, the texts which the game always shows above the picture. Read it
with `normalizeStatusLine` (`brew/engine/utils/status-line.js`), and replace it, never change it.

`style` is another optional node: `{ font?, theme?, ownTheme?, images? }`, only what is different from the default. Read it with
`normalizeStyle` or `resolveStyle` (`brew/engine/utils/story-style.js`, which has the tables of the fonts and of the themes), and replace it, never change it.
The worker sends it with `story-style`, and the page turns it into the CSS variables `--game-*` (`web/common/game-style.js`):
use them for every color and font of the game. The defaults are in `web/game/css/app.css` too, and a test compares them. A line drawn with characters needs
the class `fixed-width`. With `images: "original"` the browser shows all the images, always in an `<img>`; otherwise only those which are not SVG.
`ownTheme` is a theme of the author, `{ name, colors }`, instead of `theme`. It is a copy, which the story never updates: the themes of the
author are in the local storage (`web/builder/core/own-themes.svelte.js`), and `theme-files.js` has their rules and the files for
export and import. The preference `builder.game-theme` refers to them as `own:<name>`: turn it into a style with `ownThemes.toStyle`. They are changed only in `lib/themes/ThemesModal.svelte`, which
opens over another panel with `themeManager.open`: the form says there what to do when a theme is chosen or changed.

`automaticWords` is another optional node: `{ turns?, chance? }`, the words of the automatic variables. Read it with
`normalizeAutomaticWords` (`brew/engine/utils/variable-words.js`), and replace it, never change it. The `set-automatic-words`
operation of `save-changes` changes it.

`chanceMax` is another optional node: the maximum of the automatic variable `chance`, missing if it is `DEFAULT_CHANCE_MAX`
(`brew/engine/utils/random-numbers.js`). The `set-chance-max` operation of `save-changes` changes it. The preference
`builder.chance-max` is only for the new stories: the page passes it to `create-new-story`.

The bundled stories in `resources/brew/stories/` are edited and saved in the builder. Zips are gitignored except the `test*` ones of that folder.

The reserved words shared by all stories are in `resources/brew/reserved.json`, fetched when the engine starts and loaded by `archiving/loader/reserved-words.js`. In the `japanese` part, `aliases` are additional synonyms of an English word. A saved story contains its own copy of the reserved words: `create-new-story` adds them, and changing the locale adds the missing ones.

The "Reserved words" panel of the builder (`ReservedWordsModal.svelte`, with its logic in `reserved-words-model.js`) edits that file. The words which the code refers to by text are listed in `archiving/loader/engine-words.js`, and the panel does not let the user rename or delete them: add the word there when you add an executor for a built-in command, direction or verb.

### Names and words

- The name of a location, a thing or a character is exactly what the player types, and is unique within its type. Use `normalizeName` and `isSameName` (`brew/engine/utils/entity-names.js`): dots become spaces. Never add the location to a name, remove it or suggest it: if a name is taken, the author chooses another one.
- What comes before the name of a thing in the lists ("a", "an", "some") is decided only by `addArticle` (`brew/engine/utils/articles.js`),
  from `Thing.article`, null if it is automatic, and `Thing.noArticle`.
- An inventory is a location recognized by `Character.InventoryId`, never by its name (`nix inventory`).
- A word has the flags `isLocation`, `isThing`, `isCharacter` and `isVariable`: one word can name entities of different types, so never create two canonical words with the same text. Read them with `brew/engine/adb/word-kinds.js`, which the engine and the page share. The hooks of `entity-types.js` set those of the names when an entity is created, renamed or deleted; a synonym can only have those of its canonical word.
- A synonym of two names is one row for each of them, with the same text. The builder shows them as one word: use `getWordRows`
  and `mergeWordRows` (`lib/utils.js`), and change or delete all the rows together.

### Inheritance of the statuses

The statuses inherit from the one labelled `initial` of the same entity: directions, possibilities, consequences and image. The rules are in `brew/engine/adb/inheritance.js`, which works on plain rows because the engine and the page share it.

- A row of a status replaces the inherited ones with the same key: the direction, the canonical verb of a possibility, or the whole action of a consequence (verb, preposition and status of the supplement, whatever the target is). With `negated: true` it only removes them. `LocationStatus.noImage` does the same for the image.
- A negated consequence is a row without effects whose target is the complement itself, or the owner of a 0-action. On a location, whose `AfterStatusId` is required, "no change" is the same status before and after.
- `LocationXLocation.feedback` is what the player reads if they cannot go in a direction. A negated row can have it too, and a
  row can have only that, without `ToLocationId`: read it with `findFeedback`. `adb/exits.js` says when it is allowed.
- To know what applies in a status never read the rows with `findAllByField`: use `LocationXLocation.findAllByFromStatus`, the finders of the possibilities by location, inventory and character, and `findConsequences` (`actions/consequences.js`). In the builder use `getDirection`, `getPossibilityEntries` and `getConsequenceGroups` of `pending-changes.svelte.js`, which include the unsaved changes.
- A consequence with `anyStatus` applies whatever the status of its target is. Its `BeforeStatusId` is the initial status and
  only says what the target is, so never compare it with the current status, or with `AfterStatusId`, without checking this.
- A 2-action with `anySupplementStatus` applies whatever the status of the supplement is, and its `SupplementStatusId` is the initial
  one: never compare it without checking this. In each status of the complement, the rows for the exact status of the supplement
  replace those for any status. The current status comes before `initial`, so its rows for any status replace all the inherited
  ones for the same supplement.
- An inherited consequence on "this" applies to the status which inherits it (`retargetThis`), not to `initial`.

### Containers

- `Thing.container` is `"in"`, `"on"` or `null`. The contents are in a hidden location, `Thing.ContentsId`, which only the hooks of
  `entity-types.js` create, rename and delete. The rules are in `brew/engine/adb/containers.js`, shared with the page.
- The inventories and the contents are not places: exclude them with `getHiddenLocationIds` from every list, map or search of the
  locations. A thing can be moved to the contents of another one, but never inside itself (`isInside`), and a character cannot.
- `ThingStatus.contents` says if the contents are `hidden`, `visible` or `reachable`; `null` inherits from `initial`, where it means
  `reachable`. Never read it: use `thing.getContentsAccess()`.
- For what the main character carries use `Thing.findAllCarried`, which includes what is in the carried containers, not
  `LocationId`. For what the player can name use `names.js`: what is visible but not reachable can only be examined.
- The older stories have no `put`: their first container adds the missing `CONTAINER_WORDS`, with `reservedWords.loadOnly`.

### Darkness

- `LocationStatus.dark`, `ThingStatus.light` and `CharacterStatus.light` are true, false, or null, which inherits from `initial`. Never read
  them: use `isDarkHere()` or `isDark(location)` of `game/darkness.js`, and `adb/light.js`, which the page shares, for what a status says.
- What lists or finds what is in a location must ask `isDarkHere()` too, as `findNameable` and `getDescription` do. The reply is `too_dark`, also if
  what the player named is elsewhere: it must not reveal what is there.
- The condition `light` is about where the main character is, also for the consequences of what is elsewhere. `light-need` is about where the
  owner of the consequence is, and ignores the lights: `isLightNeededBy` of `game/darkness.js`.
- `Terminal.hasLightChanged` describes the location again after any command or event which changes the light.

### Variables and conditions

- `Variable` has `value`: the initial one in the story, and the current one in a game. Its optional `words` are the texts for
  ranges of values, which `{name:word}` shows: the rules are in `brew/engine/utils/variable-words.js`. The names and the `{name}` in the texts
  are in `brew/engine/utils/variable-names.js`.
- The automatic variables, `location`, `turns` and `chance`, are not rows of `Variable`: `story-texts.js` computes them for the texts, and
  each one is a type of condition. The page reads them from `web/builder/core/automatic-variables.js`. A variable of the story
  with the same name, which only older stories have, comes first.
- `score` and `max_score` are rows of `Variable` which every story has: `AdbLoader` adds the missing ones. They cannot be renamed
  or deleted, and can have any value, words and notes.
- `Variable.inventoryText` is what `inventory` lists after the things, unless `hiddenIfZero` and the value is 0.
  `Thing.findAllCarried` ignores the variables.
- `Variable.increaseText` and `decreaseText` are printed by `applyConsequences`, once for each variable and after the other texts, if its
  value is different at the end. Only there `{name:change}` is the difference, always positive; elsewhere it stays as it is written.
- A variable with an `itemName` can be taken and dropped. Its amounts are in `Variable.amounts`, by location id, except what the main
  character carries, which is `value`: never read or change them, use `brew/engine/adb/amounts.js`, or
  `getAmountsIn` (`lib/amounts.js`) in the lists of the builder. Replace `amounts`, never change it.
- In `names.js` such a variable is one candidate, with all its places in `amounts`, and `quantity` of a name is the number which
  the player typed. `actions/amount.js` decides how many are moved and from where, or asks it.
- `receive-character-on-*` and `receive-thing-on-*` are the consequences of `give` and `put` when an amount is received. Their owner is
  the receiver, and `GivenVariableId` is a part of the key for the inheritance. Only they can have the condition `given`.
- `LocationId` of a consequence on a variable is where its amount changes, and null is the value. So it is never set to null when the
  location is deleted: `checkNoConditionOn` refuses it.
- A random number is kept as the author writes it, e.g. `"random(1, 6)"`, also in the `value` of a condition or of a change: check
  it with `isNumberValid` and read it with `readNumber` (`brew/engine/utils/random-numbers.js`), which rolls each time.
  `story.chance` is rolled once for each command, by `executeInput`. To know if a text has changed compare `fillStableValues`.
- A consequence can have a variable as its target (`thing-on-variable`): it has `VariableId`, `operator` and `value` instead of the
  statuses. These entities are created together in `variable-consequences.js`.
- All the consequences have the list `conditions`, which must be all true. The types of the conditions, and what can be done to a
  variable, are in the tables of `brew/engine/adb/rule-types.js`, which the engine and the page share: add a new mechanic there,
  and its fields in `ConditionList.svelte`. A story with an unknown type is refused. The steps of undo share the lists: replace
  them, never change them.
- A condition on a thing is true also if the thing is in a container which is there (`isThingIn` of `containers.js`). What a
  condition refers to cannot be deleted: `runOperations` checks it at the end, for things, characters, locations and their statuses (`checkNoConditionOn`).
- A condition on a status (`thing-status` and the others with `statusOf`) has the id of the entity and `StatusId`. It is never retargeted
  for the status which inherits the consequence, but the clone of a status has its conditions on itself.
- `planConsequences` checks the conditions before anything changes. A verb which does something by itself, such as `take`, does it
  in `executeVerb`, which is not called if the conditions stop the action.
- `showStatusLine` (`brew/ui/terminal/terminal-base.js`) sends the status line to the page. `openInput` calls it: do it also
  before anything else which waits for the player after the variables changed, such as a finale.
- Every text of the story which is printed in a new way must go through `fillValues` (`brew/engine/game/story-texts.js`), before `knowledge.read`. Never the
  feedback of the engine, which can repeat what the player typed. If a new field can have `{name}`, add it to `TEXT_FIELDS` of
  `entity-types.js`, for the renames.

### Time

- The types `time-{owner}-on-{target}` are what happens without a command. They have a `moment`, one of `MOMENTS`
  (`consequence-types.js`), instead of `ActionId`: it is their key for the inheritance. They have no `otherwiseText`.
- `processing/execution/time.js` applies them: `executeInput` calls `takeSnapshot` before a command, and `consumeResults` calls `passTurn` if it took a turn, after printing its
  results and the new location, which must not show yet what happens later. With `"turn"`
  only what was already active before the command applies; then, with `"change"`, only what was not, or whose conditions were false. A turn
  is an action which succeeded: see `story.incActions`.
- `"change"` needs conditions which are not random (`areConditionsValid` of `rule-types.js`). A new type of condition which can become true by
  itself must have `isByChance`.
- `statusTurn` of a thing, a location or a character is the turn in which its current status began, for the condition `status-turns`.
  In a game change a status only with `applyConsequences`, which sets it.
- A character who moves in this way is announced when it leaves (`afterText`) and when it arrives (`arrivalText`), or with a message of the
  engine: see `observe` in `time.js`, which also decides what the player can know. By default `applyConsequences` prints every text.
- A character who wanders or follows has `movement` instead of `ToLocationId`, and `within`, the only locations where it can go, or null: replace
  it, never change it. The rules are in `brew/engine/adb/movement.js`, shared with the page.
- The results of a command have these texts in `events`, never in `texts` or `steps`, and `consumeResults` prints them after the
  answer and the location.

### Command processing

In `brew/engine/processing/`, `parsing/` maps input to typed words. `execution/base/executor-factory.js` then picks an executor by matching the exact sequence of word types, with separate tables for ASCII and Japanese word order. A new sentence shape needs an entry in both tables.

`parsing/names.js` finds what a name means, for all the executors: never look for a thing by its word elsewhere. Several words can have the same text, as synonyms of different names, so do not search the words with `findByField` or `findByWhere`, which throw: use `Word.findByText`, `Word.findByTokens` or `Word.findNameWord`. If there is more than one candidate the results have a `question`, and its answer runs the same executor again. `me` is a name with `isMe` and no word, because the player may not know the one of the main character. A command which does many things, such as `take all`, is a `StepsExecutor`: each step is the executor of a normal command, and all of them take one turn. In a list, such as `take key and lamp`, `findQuestion` asks everything before the first step: a verb which can ask something in `executeMain` must do it there too. `parsing/command-line.js` divides a line in commands, and `Terminal.commands` has those still to be done: after a command call `nextInput` and not `openInput`, which would forget them. They are dropped after an error, and wait in the `rest` of a question. `parsing/conversation.js` remembers what `it`, `again` and the answers refer to. `help` and `transcript` are special words too: their executors have `builtInName`, as the commands, which take no turn. The transcript is kept by the page (`web/game/transcript.js`), which records each `terminal-print` and `terminal-pull` from `start-transcript`, sent when a story opens, just before its intro: what must not be in it, print it only on the page. These special words are in `input-parser.js` and not in `reserved.json`, because each story has its own copy of that.

`parsing/knowledge.js` has the names which the player knows, each with its type: a known thing does not reveal the character with the same name. The parser treats the others as unknown words, and `parsing/unknown-words.js` chooses the reply only from their position. Each input adds what is visible, and `knowledge.read` must get every text of the story which is printed in a new way. It is in the savegames, and those without it know everything. Never put in a reply a name which the player may not know, and pass `knowledge.knows` to the tokenizers.

The story's `locale` (`ascii` or `japanese`, kept in `StoryDescriptor`) sets `core/i18n.js`, which selects the messages, the tokenizer and the word order. Every player-facing message goes in both `core/translations/*.json`. Executors are chosen by the English canonical text of the verb, so built-in Japanese words (the `japanese` part of `resources/brew/reserved.json`) are aliases of the English ones, never canonical words.

### Builder data flow

1. For the builder, `load-memory-zip` returns the story and all its entities, and `showStory` in `app.js` puts them in `dataMap` (`core/db/data-map.svelte.js`), the page-side copy.
2. `dataMap` is reactive: a component which reads `dataMap.get("location")` in the template, a `$derived` or an `$effect` is updated when it changes. `BuilderEditor` and `EditEntityModal` read it and pass the arrays to their children as properties. Never change its rows: replace them.
3. Everything that one click changes is saved with one call: `saveChanges(operations)` of `entity-utils.js`, or `saveEntity(type, data)` for a single entity. The operations are described in `entity-writer.js`. New entities can have a temporary negative id, which the following operations can refer to: a new location of a direction is saved in this way, before its `set-direction`.
4. The worker runs all the operations or none. It returns `{ changed: [{ type, rows }], deleted: [{ type, ids }], savedIds, story }`, with every entity that they touched, and `dataMap.apply` applies it.
5. `saveChanges` does not reject: if it fails it shows the error and returns `false`, and the form must keep the edits.

The forms keep local copies of what the user edits, and `pending-changes.svelte.js` those of the forms nested in the statuses. An `$effect` which copies properties into local state must not overwrite unsaved edits when `dataMap` changes.

`app.js` and the Svelte components are in the same bundle: both import `mainAPI`, `entityServices`, `saveEntity`, `dataMap` and `preferences` from their modules. After saving something which is not an entity call `notifySaved()`, and `entityServices.fetchStory()` if it is part of the story.

The map of the locations is in `web-components/src/lib/map/`, and is drawn with Svelte Flow (`@xyflow/svelte`). `story-map.js` turns the rows of `dataMap` into locations and exits, `map-model.js` decides what is drawn (groups, colors, layers) and `map-geometry.js` how: these are pure functions, tested in `tests/map.test.cjs`. `ExitForm.svelte` edits one direction, with the same `DirectionForm` and `pending-changes.svelte.js` as the form of the location. `LocationMapCanvas.svelte` builds the nodes and the edges again after each change, and never keeps positions of its own. The page loads only the bundle, so the CSS of the library is imported with `?inline`. `resources/brew/stories/test-map.zip` contains the same map as `tests/map-example.cjs`.

What can be saved is in the table `core/ui/ipc-handlers/entities/entity-types.js`: fields with defaults, relations, and hooks for what depends on the entity (words, initial statuses, inventories, folders). `entity-writer.js` reads it. In a hook, change other entities with the `save` and `remove` it receives, or report them with `changed`; otherwise `dataMap` will be out of date. Checks go in `beforeSave`, which must not change anything.

To make a new entity type editable, add it to that table: this also loads it into `dataMap`. Types are in kebab-case: `thing-status` is the `ThingStatus` entity.

The 56 consequence types come from `brew/engine/adb/consequence-types.js`, which drives their part of the table (`ownerColumn` is the column with the status which has the consequence); `EditStatusConsequencesForm.svelte` edits all of them. Their `afterVisibility` has three values: `true`, `false` (becomes invisible) and `null` (no change).

### Live mode and game scripts

"Debug" opens the game with `?debug=<key>`. `web/game/live.js` and `web/builder/core/live-mode.svelte.js` are the two sides of the
session, which ends when either tab ends it or disappears: `live-link.js` uses a `BroadcastChannel`, and Web Locks to know that.

- While it is watched (`watch-game`), the engine sends `game-state` each time it starts to wait for the player, and a
  `command-result` for each line typed, also with more commands, with what it printed and its transition: see `core/ui/game-watch.js`. Every new way of waiting must call `gameWaits`.
- The game has no pauses during the session (`set-pauses`): use `pressEnterTo` to wait for ENTER, and `hasPauses()` before
  any delay which is only for the player.
- `Story.getGameState()` returns the rows which a game can change. If another entity becomes mutable, add it there too.
- `liveMode` puts those rows in `dataMap`, and the written ones back at the end. The worker of the builder always has the
  written story. Use `liveMode.getWritten(type)` for what must not follow the game.
- Nothing can be changed while `liveMode.isOn`: `saveChanges` refuses it. Put new fields and buttons which change the story in
  `ReadOnlyWhileLive`, but not those which only navigate. Calls to `mainAPI` which change the story need their own check.
- `core/script/script-runner.svelte.js` has the text of the script and the run position, and runs it from the builder by reacting
  to the messages of the game: no timers, which are slow in background tabs. It also adds the commands of the user, which it
  recognizes with `isScript` and `builtIn` of the results. Whoever changes the text must move the marks of the lines too.
  `lib/debug/` has the modal, the panel and the editor, made with CodeMirror.
- The controls of the game only ask the builder, which decides. Their style, `web/common/debug-controls.css`, is shared.

## Conventions

- Every commit with a change that players, authors or engineers can notice also adds it to `CHANGELOG.md`, under `## [Unreleased]`: do it before committing, also when the user only asks to commit, and check that the changes already committed since the last tag are there too.
  - Use the headings of the released versions (`### Added`, `### Changed`, `### Removed`, `### Fixed`, `### Security`), creating those which are missing. Describe what the reader notices, not the code, and start with `Builder:` or `Game:` if it concerns only one page. If a change modifies something which is still unreleased, update its entry instead of adding another one.
  - Keep each entry compact: one sentence of 20 words at most. Add the details to `README.md` only if they are
    relevant for players, authors or developers; otherwise leave them out.
  - Leave out what nobody notices, such as refactoring, tests and small restyling.
  - Never add the heading of a version by hand: `npm version` moves what is under "Unreleased" to the new version (`scripts/release-changelog.js`), so an empty section makes an empty release. Do not add new changes to a version which has a tag.
- `web/` uses ES modules, with Svelte 5 runes in `web/builder/web-components/`. The engine in `aftertaste/` uses CommonJS (`require`/`exports`), which `web/` can import by name. Page UI uses jQuery and Bootstrap 5, which are in `web/vendor/`: never edit those files, and never load anything from other sites, because the pages must work without the network.
- When adding a Svelte component, always check it is imported in `web/builder/web-components/src/main.js`; without that import a custom element is not registered. Its `customElement` tag must match the tag used in HTML, with the `bwc-` prefix and `shadow: "none"`. Plain child components used only inside other Svelte components declare no tag.
- The sections of a form which open and close are `FormSection`s in a `FormSections` (`lib/edit/`): never write the accordion of Bootstrap
  again in a form. Pass `error` to show what is wrong in a closed section.
- When debugging `.svelte` files, never log with `fetch`; use `console.log(JSON.stringify(...))`. Fetch logging can cause infinite loops in reactive contexts.
- When using the `debug-mode` skill here, ignore its `fetch` and log-file rules, but keep the `#region DEBUG` markers around all instrumentation:
  - Page code: `console.log("[DEBUG H1]", JSON.stringify(...))`. Read the output with the Claude in Chrome `read_console_messages` tool, pattern `\[DEBUG H`. If Chrome is unavailable, ask the user to paste the filtered console output.
  - Engine code: that tool does not capture worker logs. Send them with `new BroadcastChannel("debug").postMessage("[DEBUG H1] " + JSON.stringify(...))`, and print them on the page with a listener in `web/main/main-worker.js`, placed before `new Worker(...)`: `new BroadcastChannel("debug").onmessage = (e) => console.log(e.data)`. Do not use plain `postMessage`, which goes through the IPC handler.
  - Rebuild the affected bundles after adding or removing instrumentation.
- Engine code logs with `mainLog` and page code with `webLog`, both from `brew/engine/utils/log.js`.
- `controller.setViewModule` exists to break circular `require`s; keep that indirection.
