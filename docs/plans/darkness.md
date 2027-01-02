# Darkness

Status: all the steps done on 2027-01-02.

## Context

`BACKLOG.md` asks for locations where the player sees nothing without a light, as in Zork. Today an author would need a second status
for each dark location, would have to hide its things by hand, and could not know where a lit lamp is. The engine should work out by
itself whether the main character can see.

**Decided with the user**

- **Attributes on the statuses**: a status of a location can be dark, and a status of a thing or of a character can
  give light. All are inherited from `initial`.
- In the dark the player **can only use what they carry**. It cannot be examined. What is in the place cannot be seen, named or taken.
- The engine has a **default text**, which the author can replace in each dark status.
- **Exits work as usual**, and a **new condition** "it is dark / it is lit" lets the author make the dark dangerous (a grue).

**Assumed** (to be corrected if wrong)

- Light comes from a visible thing whose status gives light and which is in the place, carried by the main character, or carried by another
  visible character who is there. In a container it counts only if its contents are visible: a lit lamp in a closed bag gives no light,
  in a glass case it does.
- A visible character whose status gives light lights the place where it is, as a firefly. The main character can too, also if it is not
  visible, for example after a potion.
- A character who gives light and follows the main character arrives after the description of the new place, as now. So in a dark
  place the player reads the dark text, then that it arrives, and then the description of the place.
- A light only matters where the main character is. It does not reach the locations nearby.
- What is dropped in the dark cannot be found again without a light, as in Zork.
- Characters in the dark cannot be named either, and nobody is announced when they leave or arrive.

**Not included**: a fuel attribute (the existing "Time" consequences with "turns in this status" already make a lamp burn out); marks
on the map; sounds or smells in the dark; a picture for the dark.

## The rules

New pure module `aftertaste/brew/engine/adb/light.js`, on plain rows as `containers.js`, which the page can share:

- `LocationStatus.dark`, `ThingStatus.light` and `CharacterStatus.light`: `true`, `false`, or `null` which inherits from `initial`, where it means `false`.
  `LocationStatus.darkDescription`: if empty, the one of `initial`, and then the text of the engine.
- `isDark(heroRow, rows)`: the status of its location is dark, and no light reaches it. It reuses `getAccess` and
  `getContainersAround` of `containers.js`.

A thin engine side (`game/darkness.js`) reads the entities and gives `isDarkHere()`. Everything below asks only this function: nobody
else reads `dark` or `light`.

The stories without these fields work as before, so `FILE_FORMAT` stays the same. Nothing new goes in the savegames: darkness is
computed from the statuses and the places, which they already have.

## The steps

| Step | What the player or the author gets                                            | Size   |
| ---- | ----------------------------------------------------------------------------- | ------ |
| 1    | The engine: dark places, lights, and the replies, without the builder          | medium |
| 2    | The builder: the fields in the statuses of locations, things and characters              | small  |
| 3    | The condition "it is dark / it is lit"                                         | small  |

Stop after each one, for the user to try it. Commit only when asked.

### Step 1: the engine

What changes when `isDarkHere()`:

| Where                                                         | In the dark                                                                     |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `Location.prototype.getDescription` (`adb/aftertaste-adb.js`) | only the dark text: no things, characters, amounts or contents                   |
| `printLocationImage` (`ui/terminal/terminal-base.js`)         | no picture                                                                      |
| `findNameable` (`parsing/names.js`)                           | only what is carried                                                            |
| `findCandidates`                                              | not the location itself, also if it is `chosen` ("it")                          |
| `InputParser.parse`                                           | `knowledge.see` does not get the location, whose name the player has not seen    |
| `noSuchEntity` (`one-action-executor.js`)                     | "It's too dark to see.", the same if the thing is there or not                   |
| `OneActionExamine`, also `x me`                               | "It's too dark to see.", no turn                                                |
| `take all`, `AllActionExecutor.moveAll` from the location     | "It's too dark to see.", because it reads the things without `findNameable`      |
| `observe` (`execution/time.js`)                               | who leaves must have been seen, with the light of before; who arrives is seen with the light of after, also its own. The texts of the location itself are shown |

- **When the light changes** the place must be described again, though nothing in the location changed: `light lamp`, `drop lamp` down a
  well, a lamp which burns out. `Terminal` keeps whether it was dark at the last description, and `consumeResults` calls
  `showChangedLocation` if `refresh` **or** if this is different, both after the command and after the events of the turn.
- An unknown name still gives "I don't know what you're talking about.": the dark must not reveal that a thing exists.
- A light which goes out in the turn was visible before: `isSeen` is read before the change, so its text is printed.
- `inventory`, `drop`, `put` in a carried bag, verbs used alone, directions and `memory` do not change.
- New messages in both `translations/*.json`: `dark_location` ("It is pitch dark. You can't see anything." / 「真っ暗で、何も見えません。」)
  and `too_dark` ("It's too dark to see." / 「暗くて見えません。」).
- `entity-types.js`: the fields with default `null` in `location-status` (next to `withNoImage`) `thing-status` (next to
  `withContents`) and `character-status`, and `darkDescription` in `TEXT_FIELDS`, for the renames of the variables.

### Step 2: the builder

- `EditLocationStatusBasicForm.svelte`: select "Light": "Lit" / "Dark", and in the other statuses "As in initial (…)", as the contents of a
  container in `EditThingStatusBasicForm.svelte`. If it is dark, also inherited, the textarea "Description in the dark" with the default
  text as placeholder.
- `EditThingStatusBasicForm.svelte`, and the same form of the characters: select "Gives light": "No" / "Yes", with the same inherited option.
- The new fields also go where the forms copy or compare a status: `EditLocationForm.svelte`, `EditThingForm.svelte` and `EditCharacterForm.svelte`
  (`createStatusEqualityChecker`, loading, new status), `handleStatusChange`, and the copy of a status in `pending-changes.svelte.js`.
- `entity-search.js`: check whether its search covers the texts of the statuses, and add `darkDescription` if so.

### Step 3: the condition

- `rule-types.js`: type `light`, without relations or value, with the operators `is-dark` and `is-lit`; `test` calls `game.isDark()`, added in
  `consequences.js`. It is not `isByChance`, so "as soon as" can use it.
- `ConditionList.svelte`: button "Add condition on the light", and a row with only the operator. Check its text in
  `EditStatusConsequencesForm.svelte`, which uses `describe`.
- It is about the place of the main character, also for the consequences of a thing which is elsewhere.
- Example for the README, a grue on the main character: "each turn", if it is dark, add 1 to `fear`; "as soon as" `fear` ≥ 3, a finale; "as soon
  as" it is lit, set `fear` to 0.

## Documents, in each step

- `README.md`: a section "Darkness" after "Containers", with a lamp (`off`, `lit`) and a cave, and the warnings about what is dropped in
  the dark and about a lamp which can be lit only if it is carried. One line for the players. "Conditions" in step 3.
- `CHANGELOG.md` under "Unreleased", at most 20 words for each entry. `BACKLOG.md`: remove "Darkness" in step 3.
- `CLAUDE.md`: never read `dark` or `light`, use `isDarkHere`; a new way of listing or finding what is in a place must ask it too.
- Save this plan as `docs/plans/darkness.md` at the start, with its status.

## Verification

Only the new tests, each command starting with `nvm use &&`, with a new story (`create-new-story`) or the `test*.zip` ones.

- **Engine**, new `tests/darkness.test.cjs`:
  1. a dark place: text by default, of the author and inherited; no picture; `look`; a status which is lit again
  2. the light: carried, in the place, carried by another character, a character who gives light, in an open, closed and glass container, invisible; the status which
     inherits it and the one which turns it off
  3. the replies: examine, `x me`, take, `take all`, `it`, a known name which is there and one which is not, an unknown name; `inventory` and
     `drop` work; no turn for a refusal
  4. the place is described when the lamp is lit, goes out, burns out in the turn, and not twice when the player also moves
  5. characters who arrive and leave in the dark are not announced, but one who gives light is: it follows the player into a dark
     place, which is then described, and leaves it dark again when it goes away; the texts of the location are
  6. save and load with a lit lamp; Japanese messages
  7. the condition, with "each turn" and "as soon as"; a grue until its finale
- **Related engine tests**, because shared code changes: `names`, `containers`, `time`, `knowledge`, `me`, `all-containers`, `picture`, run in
  parallel.
- **Web**, after the build: the fields of both statuses are saved, inherited and undone (`tests/web/forms.spec.js`); the condition
  (`tests/web/consequences.spec.js`).
- **By hand** on `http://localhost:5500`: a cave and a lamp made in the builder, played with "Debug".
- The whole suites only when the user asks: suggest `npm test` after step 1, which touches what all the commands use.
