# Containers

Status: steps 1 to 5 of the order below are done on 2026-12-30. Planned on the same day.

## Goal

A thing can contain other things: a chest, a bag, a glass case, or a table with something on it. The player takes things
from it and puts things in it, and what is inside moves with it.

Not in this plan: limits on the contents, neither numbers nor a choice of the things, because normal things with
consequences are enough for a scabbard or a lock; `take all from chest` and `put all in chest`; characters inside a container;
the condition on where a thing is, and the variables which can be taken, which have their own entries in `BACKLOG.md`.

## What the player sees

| Input or event                              | Result                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| description of the location                 | a line for each container with visible contents: "In the chest: a lamp." |
| `open chest`, or any other action           | the same line, if the action made the contents visible                   |
| `examine chest`                             | the description, then the same line, or "There is nothing in the chest." |
| `inventory`                                 | the things, then the same line for the containers which are carried      |
| `take lamp`                                 | also takes it from a container, if the contents can be reached           |
| `take lamp from chest`                      | the same, but only from the chest                                        |
| `put lamp in chest`, `put lamp on table`    | moves the lamp, then the consequences of the author happen               |
| `take lamp`, with the lamp in a glass case  | "You can't reach the lamp."                                              |
| `drop lamp`, with the lamp in a carried bag | drops it, if the contents can be reached                                 |
| `take all`, `drop all`                      | ignore what is inside, as if it were not there                           |

"In the chest: a lamp" replaces the "The chest contains: a lamp" of the first idea: it is also right for plural names, and
for surfaces it only changes to "On the table".

## Model

### Data

- `Thing.container`: `null`, `"in"` or `"on"`. It says if the thing is a container, and which preposition it wants. `"on"` is
  a surface.
- `Thing.ContentsId`: the hidden location with the contents, as `Character.InventoryId`. The worker creates and deletes it
  when `container` changes: the page never sends it. Its name is `<thing> contents`, it is `protected`, and it has no status and
  no name word, as the inventories.
- `ThingStatus.contents`: `null`, `"hidden"`, `"visible"` (but not reachable) or `"reachable"`. `null` inherits from `initial`,
  and in `initial` it means `"reachable"`. A surface is always reachable, whatever its statuses say.

A contained thing has the hidden location in its `LocationId`, and nothing else. So the savegames, which have the name of the
location, and the consequences which move a thing work without changes. `Thing.toDelta` must leave out `ContentsId`, as the
other ids.

`FILE_FORMAT` stays 2: the new fields are optional, as when the variables were added. A missing field is the same as `null`.

### Shared rules

A new file, `brew/engine/adb/containers.js`, with pure functions on plain rows, because the engine and the page need the same
answers:

- `getAccess(thing, status, initialStatus)` returns `"hidden"`, `"visible"` or `"reachable"`, or `null` if the thing is not a
  container.
- `getContainersAround(locationId, things)` follows the chain of the containers, from the inner to the outer one. It stops also if
  the chain is a circle. `isInside(locationId, container, things)` uses it.
- `getHiddenLocationIds(characters, things)`: the inventories and the contents. It replaces `getInventoryIds` of the page and
  the similar code of the worker.

A thing can never be inside itself. `beforeSave` of the things refuses it in the builder. In a game `put` refuses it with a
message, and a consequence which would do it does not move the thing, and logs a warning.

## Engine

### 1. What can be named (`parsing/names.js`)

This is the central part. Today a candidate is "here" or "in the inventory" (`isInInventory`). It gets three more fields:

- `container`: the thing which directly contains it, or `null`.
- `isCarried`: true for what is in the inventory, and for what is in a carried container, at any depth.
- `isReachable`: false if any container around it is only `"visible"`.

`findNameable` follows the visible contents of the visible things, both here and in the inventory. `isInInventory` stays true only
for what is directly in the inventory. The verbs which want a position use them in this way:

- **inventory** (`drop`, `put`) accepts all that `isCarried`, so `drop lamp` works with the lamp in the bag.
- **location** (`take`) accepts all that is not directly in the inventory, so `take lamp` moves the lamp from the bag to the
  inventory.

`knowledge.see` already receives all that `findNameable` returns, so the names of what is in a closed chest stay unknown.

What is not reachable can only be examined. The check is in `checkComplement` and `checkSupplement`, so that it is the same for all
the verbs.

### 2. Effects of what is carried

The possibilities of the things (`ThingStatusPossibility.findAllByInventory`) and the verbs used alone (`ZeroActionDo.findConsequences`)
now read only the things whose `LocationId` is the inventory. Both must use one function which also returns what is in the carried
containers, at any depth. It does not check if the contents can be seen or reached, as now it does not check if a thing in the
inventory is visible.

### 3. Texts

`Location.getDescription` (`aftertaste-adb.js`), `CommandInventory` and `OneActionExamine` use one function which writes the
lines of the contents, also of the containers inside the others. It lists all the visible things, not only the takeable ones
as "You see" does: nothing else tells that they are there.

`OneActionDo` and `TwoActionDo` compare the access of the complement, and of the supplement, before and after the consequences. If its contents were
hidden and now are not, they add the line, or "There is nothing in the chest.", after the texts of the author, unless the location is described again anyway.

The new messages go in both `core/translations/*.json`.

### 4. `put` (built-in verb with two names)

- `reserved.json`: a new section `twoActions` with `put`, whose complement must be in the inventory, also inside a carried container. In Japanese its aliases are
  the forms of 入れる and 置く. `ENGINE_WORDS` gets `put`, and the prepositions and particles which the code now reads:
  `in`, `on` and に, and with `take ... from` also `from` and から.
- `TwoActionDo` gets `executeVerb`, called between `planConsequences` and `applyConsequences` as in `OneActionDo`: the conditions
  can stop the move, and a consequence can then move the thing elsewhere.
- `TwoActionPut` extends it, and is the first executor of `TwoActionResolver`. It moves the thing if the supplement is a
  container, the preposition is the right one, and the contents can be reached. In Japanese に is right for both prepositions.
- In all the other cases it does what `TwoActionDo` does now: `put key in lock` has only the consequences of the author. If there
  are none, the answer for a container which is closed is "You can't put anything in the chest."
- A thing which is not `droppable` cannot be put anywhere, and nothing can be put in itself or in what it contains.

### 5. `take ... from`

`take` is a verb with one name, and a word has only one type. So `executor-factory.js` gets a new shape in both tables:

- ASCII: `_1_action, name, preposition, name`
- Japanese: `_1_action, particle, name, particle, name`. `JapaneseWordMapper` already accepts the two names in any order.

Its executor accepts only `take` with `from` (から), and otherwise gives the same answer as a sentence which is not understood. It
finds the container first, then looks for the thing only inside it, and runs `OneActionTake`: so possibilities and consequences are
those of `take lamp`. If the thing is not there, "You can't see any lamp in the chest.", or "You can't take anything from the chest." if it is closed: the
player cannot know what is inside.

A sentence without the thing, such as 箱から取る, asks what to take: it must not take the box.

### 6. Existing stories

Each story has its own copy of the reserved words, so the existing ones have no `put`. **When a thing becomes a container, the
worker adds the words which the containers need**, if they are missing, with `reservedWords.loadOnly(CONTAINER_WORDS)`, and reports
them with `changed`. Nothing is converted while loading, and a story without containers does not change.

Not all the missing words, as `load()` does: it takes the synonyms of a new word also from the words of the author, which then
have no canonical word. For the same reason `put` has no synonyms in English, such as `insert`.

A word of the author with the same text stays as it is. If a story already has its own `put` with two names it becomes the
built-in one, which is right. If its `put` is something else, such as a synonym of `insert`, the author must change it: the form
of the thing says so.

## Builder

- **Form of the thing**: "Container", with "No", "Things go in it" and "Things go on it". Under it, the links to the contents, with
  the button which adds one, as for the inventory in `EditCharacterForm.svelte`. It cannot become "No" while it is not empty.
- **Form of the status**: "Contents", with "Hidden", "Visible, but not reachable" and "Reachable". In the statuses which are not
  `initial` there is also "Inherited", with the value. It is shown only if the thing is a container, and not for a surface.
- **"Location" of a thing, and "Moves to" of a consequence on a thing**: they also list the containers, except the thing itself and
  what it contains. A character cannot be moved to a container, so its lists do not have them.
- **Hidden locations**: use `getHiddenLocationIds` wherever `getInventoryIds` is used now: lists, cards, map, exits and search. The
  search shows a contained thing where its outermost container is. The preference which shows the inventories also shows these.
- **Rename and folder**: the hidden location follows the thing, as `setInventoryLocation` does. `beforeSave` refuses a name if
  `<name> contents` is taken.
- **Delete**: `beforeDelete` refuses a container which is not empty, and says what is inside. The hidden location cannot be deleted
  alone. A consequence which moved something there loses its "Moves to", as with any location.
- **Delete a folder** (`deleteFolder` of `entity-writer.js`): the contents are deleted before their container. If some are in
  another folder the whole operation is refused. A hidden location whose thing is in another folder goes there.

## Order

Each step can be committed alone, and leaves everything working.

1. (done) Data: fields, `containers.js`, hooks of `entity-types.js`, folders, hidden locations out of the map and the lists.
2. (done) Engine: names, reach, effects of what is carried, texts, the consequences which would put a container in itself, and `take` without `from`. A chest prepared by the author is playable.
3. (done) `put`, with the reserved words also for the existing stories.
4. (done) `take ... from`.
5. (done) Builder: form of the thing, of the statuses, and lists of the locations.
6. `README.md`, `CLAUDE.md`, a container in one of the `test*.zip` stories. `CHANGELOG.md` with each step.

Before step 5 the containers could only be created with `save-changes`, as the engine tests do.

## Tests

Engine, in a new `tests/containers.test.cjs`, with a story made with `create-new-story`:

1. The contents are hidden, visible or reachable according to the status, also inherited.
2. The names of what is in a closed container are not understood, and are known after it is opened.
3. A container inside another one: the outer one hides everything.
4. `take`, `drop` and `examine` from the chest, from the glass case and from the carried bag, open and closed.
5. `put`: with and without consequences, from a carried bag, stopped by a condition, with the wrong preposition, in itself, in a closed container.
6. `put key in lock` without containers does the same as before.
7. `take ... from`, with the thing elsewhere, and with a synonym of two things of which only one is in the container.
8. Both sentences in Japanese, with the two names in both orders.
9. A carried bag moves with its contents, and a savegame restores them. A `restart` puts them back.
10. A consequence which would put a container in itself does nothing.
11. Create, rename, delete and undo a container; delete a folder with a container and its contents.
12. A story without `put` gets it with its first container, and its own `put` is kept.
13. A possibility and a verb used alone of a thing in a carried bag apply, also in a bag inside another one, and no longer after
    the bag is dropped.

Browser: the two forms, their values after loading the zip again, a thing added from the form of the container, and no hidden
location in the map and in the lists of the exits.

## Decisions

Taken on 2026-12-30:

1. **What is in a carried container has the same effects as what is directly in the inventory**: its possibilities and its verbs
   used alone apply. If a ring must be worn to have an effect, the author does it with an action which changes its status.
2. **`put` wants a thing which is carried**, directly or in a container. Otherwise the answer is "You do not possess the lamp.", as for `drop`. Taking it
   automatically would skip the consequences of `take`, or run two actions in one.
3. **`drop` and `put` work directly with what is in a carried container**, if it can be reached: the player does not have to take
   it out first. If it cannot, the answer is "You can't reach the lamp.", as for `take`.
