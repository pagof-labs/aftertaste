# Reset the stories saved by the builder on `restart` and `load`

Status: done on 2026-12-23. All the checks below pass.

## Problem

In the stories saved by the builder (`adb.type`), `AdbLoader.reset` is empty:

- `restart` says "Game restarted" and clears the stats, but statuses, positions, visibility and memories stay as they
  were.
- `load` during a game first calls `game.restart()` (`aftertaste/brew/brew-services.js`), then applies only the deltas in
  the file. Whatever changed after saving, and is not in the file, stays changed.

The YAML stories (`can.type`) are not affected: their loaders read the files again.

## Cause

`AdbLoader.load` assigns `ADB._d = saveInfo.db`. The game changes the same objects which are kept in `memoryAdbRack`, so
there is no copy of the initial state left.

## Fix

- `aftertaste/brew/engine/archiving/memory-adb-rack.js`: `add` keeps the JSON text, and `get` returns a new
  `StorySaveInfo` each time, with `StorySaveInfo.fromJSON(JSON.parse(...))`. First check that the other readers
  (`story-registry.js`, `file-finders.js`) only read it.
- `aftertaste/brew/engine/archiving/loader/adb-loaders/adb-loader.js`: `reset(storyPath)` calls `load(storyPath)`, then
  `deltas.clear()`. Without it, a game saved after `restart` would contain the deltas of the previous one.
- `game.restart()` does not change: after the reset it clears the stats and remembers the intro again.

To check: no module keeps references to entities from before the reset; memory used by big stories; `create-new-story`,
which uses the same rack.

## Verification

In the browser, with a story saved by the builder in which a consequence shows a hidden thing, one changes the status of
a character and one the status of the location:

1. Run the three actions, then `restart`: everything is back to its initial state.
2. Run them again: they work, and a second `restart` resets them again.
3. `save` right after `restart`: the file contains only the memory of the intro.
4. Run one action, `save`, run another one, `load`: only the first one is still applied.
5. Regression: the same steps with a YAML story; in the builder, create a new story, save it and load it again.

`restart` asks for confirmation and `load` opens a file picker: both are native dialogs, which browser automation cannot
operate.
