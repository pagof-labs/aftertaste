# Worker / front end architecture: fixes and cleanup

Status: all phases done on 2026-12-23. In phase 6 `version` stays in `pending-changes.svelte.js`, but only to close the open forms and to read the images again after a save: images are not in the store.

## Context

The review found that the split between engine worker and page is sound, but:

- Errors do not cross the thread boundary: calls hang, the game freezes, startup fails silently.
- ADB foreign-key indexes get corrupted and are saved in the story files (62 and 72 duplicates in two bundled stories).
- The builder keeps its second copy of the data in sync by hand, with special cases per type.
- Story text is inserted as raw HTML, so a story can run scripts.

Outcome: failures are always reported, indexes are always right, and an entity change has one path from worker to UI.

Decisions taken: Vite migration included, as the last phase; tests with `node --test`; **no markup** in story text, only line breaks.

Each phase leaves the app working and can be its own commit. Stop after any phase.

## Phase 0: test setup

- Add `aftertaste/package.json` with `{ "type": "commonjs" }`: Node otherwise reads the engine files as ES modules. Check that browserify still builds.
- Add `tests/*.test.cjs`, and set `npm test` to `node --test` on them. A helper stubs `addEventListener` / `postMessage` (used by `ipc-main.js` on load) and joins two `IPC` instances with `structuredClone`.
- First tests describe today's correct behaviour: every zip in `resources/brew/stories/` loads, saves and loads again with the same rows; save and delete of each entity type.
- Copy this plan to `docs/plans/worker-frontend-architecture.md` and link it from `BACKLOG.md`.

## Phase 1: errors cross the boundary

**IPC** (`aftertaste/core/ipc/ipc.js`, `message.js`)
- Replies carry `{ ok: true, value }` or `{ ok: false, error: { name, message, stack } }`. `invoke` rejects with a real `Error`.
- An `invoke` without a handler gets an error reply. A failing `send` handler is logged.
- Drop `_isNative`, which runs a regex for each message.

**Loading a zip** (`story-handlers.js`, `zip-loader.js`, `loader.js`, `web/builder/app.js`, `web/game/app.js`)
- `load-memory-zip` becomes an `invoke`; errors propagate instead of being turned into `open-alert`. The page shows the alert.
- Split `loadUnifiedZip` into validate, then commit. Clear `deletedImagePaths` / `newImages` only on commit: today a failed load also forgets the image changes of the open story.
- Builder: hide and empty the editor only once the load is valid. Until then show just the loading overlay, and on failure restore the previous state, including `storyLoaded`.
- If the load fails after the commit, show "No story loaded" in the builder and the start view in the game.
- Reset the file input, so that the same file can be chosen again.

**Game** (`terminal-listeners.js`, `view-management.js`)
- Wrap the input, Enter and confirm listeners: on error log it, print a new i18n message (`en.json` and `ja.json`), and reopen the input.
- Reset the listener *before* calling it. Today it is reset after, which would erase a listener set synchronously by the callback.

**Startup** (`aftertaste/main.js`, `web/main/main-worker.js`)
- Catch errors in `Main.startup()` and report them with `open-alert`. Add `worker.onerror`.

**Callers:** `saveStoryZip` in `web/builder/app.js` has no `catch`: add one with an alert. Check that the existing ones (`EditStoryCard`, new story, play) now work.

Tests: throwing handler, missing handler, array return values, invalid zip leaves the open story unchanged.

## Phase 2: ADB indexes

In `aftertaste/adb/adb.js` and `adb-entity-definition.js`:
- `addBy` ignores an id which is already there. Setters remove the row from its previous parent first.
- `update()` and `insert()` re-index every changed foreign key, so `update({ LocationId })` is correct.
- `findByField` on an indexed column returns the row, not its id.
- Add `ADB.rebuildIndexes()`. `adb-loader.js` calls it after `_rehydrateEntities()`, which repairs existing files. Take the list of indexed columns from the tables defined in code, not from the file, which may lack newer relations.

Then remove the workarounds: the fallbacks in `text-group-handlers.js`, `terminal.js` (`transition`) and `adb-loader.js` (intro), "clear first" in `consequence-handlers.js`, and the unused logging code in `_rehydrateEntities`.

The story format does not change. Tests: same value set twice, move with setter and with `update`, clear, delete, and a file with duplicates is clean after load and save. Text groups keep the order of their pages.

## Phase 3: no HTML in the terminal

- `web/game/app.js`: `terminalHistoryAppend` uses `.text()`, with `white-space: pre-wrap` on `#terminal-history p`.
- The engine sends plain text: `<br>` becomes `\n` and `&nbsp;` becomes `\u00a0`, in `terminal.js`, `terminal-base.js`, `command-memory.js`, `command-stats.js`.
- `TerminalBase.print` calls `trim()`, which also removes `\u00a0`: strip only the trailing newline, or empty lines and centred titles disappear.
- The bundled stories contain no tags, so none needs converting.

Check visually: prelude header, loading animation, `stats`, `memory`, finale, location with characters and things, Japanese story. Then a story with `<img onerror=...>` in a description must show it as text.

## Phase 4: smaller cleanups

- **Dead code:** Electron leftovers (`setDialog`, `setWindow`, `handleChooseDirectory`, `chooseOpenDirectory`, `adjustPromptLabelSize`), `loadMemoryAdb`, `saveStoryAdb`, `clearAdb`, and all `Array.isArray(result)` unwrapping.
- **Preferences:** remove the page → worker → page calls (`preferences-handlers.js`, `preferences-ipc.js`, the `mainAPI` methods). Components already import `web/common/preferences.js`.
- **Binary data:** zips cross as `ArrayBuffer`. Move the zip building repeated in `save-story-zip` and `create-new-story` to one function.
- **Images:** `save-image-file` already updates the zip in memory. Make `delete-image-file` do the same, and drop `newImages` and `deletedImagePaths`.
- **Memory:** the two racks keep only the current story.
- **Play:** new `web/common/play-transfer.js` passes the zip through IndexedDB instead of base64 in `localStorage`; the game deletes it after reading.
- **Drawing:** `putPixel` collects pixels and sends them in batches. The speed of the animation depends on the elapsed time and not on the number of `setTimeout` calls, which can take 90 ms instead of 4: until the image is complete the prompt stays hidden.
- **Play time (bug):** the builder saves its own stats in the zip, and a new game starts counting from them: a story just started says "You played for 3 minutes". Clear the stats in `Terminal.start()`, or when the game loads a story, and save them empty in `story.json`. Loading a `.save` must still restore them. Add a test.

## Phase 5: table-driven handlers

- Extend the pattern of `consequence-handlers.js` (`getRelations`, resolve everything before writing) to all types. One table per type: fields with defaults, relations with `required`, and optional hooks `beforeSave`, `afterSave`, `afterDelete`.
- Hooks keep the custom logic: names and words (`trimThingName` in `utils.js`), initial status, inventory location, folders, texts of a text group, canonical words.
- Two channels, `save-entity(type, data)` and `delete-entity(type, id)`, replace the per-type ones, `mainAPI` methods and most of `entity-save-services.js`.
- New response: `{ changed: [{ type, rows }], deleted: [{ type, ids }], savedId }`, instead of `savedEntity` and `invalidated`. Expected failures throw.
- `delete-thing-status` removes the consequences but not the possibilities of the status. Check the three status types, and delete possibilities and directions too.

Convert one type at a time, simplest first: possibilities, directions, statuses, word, text group, folder, thing, location, character. While converting, the page accepts both responses. The Phase 0 tests must pass unchanged, apart from the response format.

## Phase 6: one reactive store in the builder

- `web/builder/core/db/data-map.js` becomes `data-map.svelte.js`: the values are in a `SvelteMap` from `svelte/reactivity`, so reading `dataMap.get("location")` in a component is reactive. It gains `apply({ changed, deleted })`. Since phase 7 there is only one bundle, so `app.js` and the components import the same store.
- Only `BuilderEditor` and `EditEntityModal` read the store. They pass the same props as now to the forms, which limits the changes.
- A save becomes: call the worker, then `dataMap.apply(response)`.
- Remove `refetchInvalidated`, the three repeated blocks and `getPropertyName` in `entity-utils.js`; the `.set(...)` calls for entities in `app.js`; refetching and 50 ms delays in `EntityTreeView.svelte`; `version` in `pending-changes.svelte.js`; the `entities-invalidated` event. Dispatch `story-saved` from one place.
- On `all-loaded`, one `fetch-all` call replaces about 30 in sequence.

**Main risk:** forms copy props into local state in `$effect`s, so a store update during a save with several steps could discard unsaved edits. Check each form with "save and continue", with a cloned status, and with a failed save.

## Phase 7: one Vite build

- Move the Svelte dependencies to the root `package.json`. Remove browserify, watchify, uglify-js, and the nested package.
- A build script runs three IIFE builds with the **same output names** (`main-bundle.js`, `game-bundle.js`, `builder-bundle.js`). Live Server on port 5500 and `new Worker("main-bundle.js")` stay as they are. `builder.html` drops the `bwc.iife.js` tag.
- Convert `web/` to ES modules. Keep the engine in CommonJS, which the bundler reads: its circular `require`s make a conversion risky, with little gain.
- Replace the `window.*` globals with imports, and delete both `window-utils` files and `form-utils` wrappers.
- Node built-ins are no longer added automatically: replace `path.extname` in `terminal-base.js` and `Buffer` in the story handlers; check `process` in `core/config.js`.
- Minifying must keep class names: `log.js` compares `constructor.name` with `"LogLevelClass"`. Use `instanceof` there and look for similar cases.
- `adbClearAll` assigns an undeclared variable, which fails in strict mode: declare it.
- `npm run build` must fail when a bundle fails. Remove the stale `dist` and `deploy` scripts, and `dist.sh`.
- Update `start-dev.sh` and the `rebuild-svelte` skill.

## Documentation

Update `CLAUDE.md` in the phase that makes it wrong: tests (0), `invoke` without a handler (1), `belongsTo` warnings (2), handler response and how to add an entity type (5), builder data flow (6), commands and globals (7).

## Verification

After each phase: `npm test`, build each bundle separately to see errors, then in the browser on `http://localhost:5500` with the running server:

1. **Builder:** load `test-consequences.zip`; edit, create, clone and delete an entity of each type; rename a location with images; move folders; save the zip and load it again.
2. **Builder, failures:** load a text file renamed `.zip` with unsaved changes: alert, and the story is still there and can be saved.
3. **Game:** play `test.zip` and `test_ja.zip`; `save`, `load`, `restart`, `quit`; "Play" from the builder.
4. **Game, failures:** throw temporarily in an executor: an error is shown and the prompt comes back. Rename `reserved.json` temporarily: the page reports it.

Reloading the page empties the builder, so save any open story before starting.
