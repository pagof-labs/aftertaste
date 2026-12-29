# Browser tests for the rest of the builder

Status: all the steps of the order below are done on 2026-12-24.

## Goal

`npm run test:web` covers the game, the story files, the words, the locations, the creation of folders and the reserved
words. This plan adds the forms of things, characters and text groups, the consequences, the images, the preferences,
and drag and drop: about 30 tests.

The engine tests already check what is saved, for each entity type and for the 18 consequence types
(`tests/entities.test.cjs`, `tests/stories.test.cjs`). The browser tests check what only the page does: that the forms
send the right data, show it again, and keep or discard the edits. They do not repeat every combination.

## Bugs found, and fixed

Each one has a test, which failed before the fix.

1. **The new texts of a saved text group were mixed up.** Typing in one changed all the new ones, and deleting one deleted
   them all: `EditTextGroupForm.svelte` found the texts by id, and the new ones have none. It now compares by reference,
   as it already did for a new group.
2. **Closing a word or a text group did not discard the edits**, which were still there when the same one was opened
   again. Both forms now use `setupModalReset`, as the others do.

## Files

| File in `tests/web/`   | Contents                                                       | Story                   |
| ---------------------- | -------------------------------------------------------------- | ----------------------- |
| `fixtures.js`          | new helpers, see below                                         |                         |
| `forms.spec.js`        | things, characters, text groups; the "entities" tests of today | `test.zip`              |
| `consequences.spec.js` | consequences                                                   | `test-consequences.zip` |
| `images.spec.js`       | images of the locations                                        | `test.zip`              |
| `preferences.spec.js`  | preferences                                                    | `test.zip`              |
| `folders.spec.js`      | drag and drop; the folder test of today                        | `test-consequences.zip` |

`builder.spec.js` keeps the story files and the reserved words. The stories do not need changes.

New helpers of `BuilderPage`:

- `close()` closes a form without saving.
- `reopen(name, testInfo)` saves the zip, loads it again and opens the entity. Only one test for each form needs it: the
  others can close the modal and open it again.
- `folder(name)` returns the bar of a folder, and `openFolder(name)` expands it.
- `openStatus(label, section)` expands a status and one of its sections: "Basic status information", "Actions", "Image",
  "Directions" or "Possibilities". `status(label)` returns its card, and `addStatus(source)` adds one.

## Tests

### 1. Things (done)

1. A thing created from the lists gets its "initial" status, and "Save and continue" keeps the form open.
2. Name, location, folder, plural, visible, takeable and droppable are the same after loading the zip again.
3. A thing added from the menu of a folder is visible, takeable and droppable, and is in the first location of the
   folder.
4. A status is added from scratch and by cloning: the clone has the description of the original, and an empty or
   duplicate label cannot be saved.
5. The current status can be changed, and "initial" can be neither renamed nor deleted.
6. A possibility is added to a status, changed and deleted. The same component is used by all the forms.

### 2. Characters (done)

1. A new character gets an "initial" status and its inventory, which is shown but cannot be chosen.
2. All the fields of a status, with transition and finale, are the same after loading the zip again.
3. The main character has its badge, and keeps it when it is renamed; the story card shows the new name.

### 3. Text groups (done)

1. A group with two texts is created, and both are shown in order when it is opened again.
2. Two texts added to a saved group keep their own content (bug 1).
3. Deleting one of two new texts leaves the other (bug 1), and deleting a saved one keeps the order of the rest.
4. A group without a name cannot be saved.
5. Closing the form discards the edits (bug 2). The same test for a word.

### 4. Consequences (done)

1. The saved ones are described correctly: `.start.lever` shows "pull this" and ".start.hatch (initial): becomes
   visible".
2. A one-action consequence is created on "this", with a new status and a feedback.
3. A two-action consequence is created: preposition and supplement appear only for these verbs, and changing the type or
   the entity empties the fields which depend on it.
4. An incomplete consequence prevents saving, and is marked "Incomplete" if the status is opened again.
5. "Cancel" removes a new consequence, and restores a changed one.
6. Deleting asks for a confirmation: refuse, then accept.
7. The three values of the visibility (no change, visible, invisible) are the same after saving.
8. From the builder to the game: change the feedback of "pull" on the lever, click "Play" and type `pull lever`. The new
   feedback is printed, and the hatch can be examined, which it could not before.

### 5. Images (done)

1. The saved image is shown, and opens in full size.
2. A new SVG replaces it, and is still there after loading the zip again.
3. Removing it asks for a confirmation: refuse, then accept and save.
4. A file which is not an SVG is refused with a message.
5. A cloned status has a copy of the image.
6. Closing the form discards a new image.
7. A location keeps its images when it is renamed: they are named after it.

### 6. Preferences (done)

1. "Show inventory locations" and "Show reserved words" change the lists at once, without a reload, and are kept after
   one.
2. "Cancel" changes nothing.
3. With "Auto-save reverse directions" enabled, a direction to another location creates also the one which leads back;
   when it is disabled, it does not.

### 7. Drag and drop (done)

1. A thing dropped on a folder moves there: the folder is expanded, and the change is still there after loading the zip
   again.
2. A thing dropped on "other entities" leaves its folder.
3. A folder dropped on another one moves with its subfolders and entities: `story/locations` on `characters` becomes
   `story/characters/locations`.
4. A folder dropped on itself or on one of its subfolders does not change, and the story has no unsaved changes.
5. A folder dropped on "other entities" is refused with a message.
6. Dragging does not open the form of the entity, and dropping it outside the folders changes nothing.
7. A folder dropped on one which has a subfolder with the same name is refused with a message.

## What to know when writing them

The first two were checked with a trial test, the others come from the code and from how Playwright works:

- `locator.dragTo()` works with the native drag and drop of the tree. Drag a folder by the empty part of its bar, e.g.
  `sourcePosition: { x: 600, y: 10 }`: its name is a button which is not draggable.
- To check that nothing was saved use `expectNoChanges()`: after a save the badge "not saved to .zip" appears only when
  the other one, which hides it, is gone.
- The folders ignore the clicks for 100 ms after a drag: `openFolder()` tries again.
- "Set Image" opens a file chooser, so `setFiles` can pass an SVG from memory. To check which image is shown, use one
  with a known size and read `naturalWidth`.
- The preferences are loaded again at the end of the opening transition: wait until the modal has no `showing` class, or
  what was clicked before is lost.
- Each test has its own `localStorage`, so the preferences do not need a cleanup.
- `getByLabel("Name")` also matches "Name in location descriptions" and "Name in replies": use `exact: true`.
- The selects of the directions have the same labels for all the directions: use their ids, e.g. `#directionLocation_N`,
  inside the open status.

## Order

Each step is a commit which leaves all the tests green.

1. Done: split the files and add the helpers.
2. Done: text groups, with the two fixes.
3. Done: things and characters.
4. Done: consequences.
5. Done: images.
6. Done: drag and drop.
7. Done: preferences.

## Verification

- `npm run test:web -- --repeat-each=3` passes without retries, and so does `npm test`.
- Each group is able to fail: break the code which it covers, build, and see the right test fail.
- A run does not reload the pages open with Live Server.
- The whole suite stays below one minute. It takes about 40 seconds now.

## Not included

- Playing all the 18 consequence types. It does not need a browser: `tests/consequences.test.cjs` does it in the engine.
- Firefox and WebKit, tests of the appearance, and saving with the native file picker.
