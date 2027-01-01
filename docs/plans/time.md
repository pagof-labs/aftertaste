# Time: what happens without a command

Status: steps 1 to 4 done on 2027-01-01. Step 5 waits for a decision.

## Context

`BACKLOG.md` ("Time") asks for things which happen by themselves: a lamp which goes out, characters which move, a finale when the
health is 0. Today every consequence starts from a verb typed by the player. The game already counts the turns (`story.turns`),
but nothing depends on them except a condition of those verbs.

**Decided with the user**

- The time events are consequences of the **statuses**, with two new "actions" instead of a verb.
- A turn is a **successful action**, as today (not commands, failures or questions), plus a new built-in verb **`wait`** (`z`).
- Characters move on **fixed routes**, **wander**, or **follow** the hero; the last two can be limited to a **list of locations**.
- The player reads only **what happens here**; "The guard leaves." and "The guard arrives." are automatic, and can be replaced.

**Not included**: real time, `wait 5`, "once every N turns" (a variable or `chance` does it), things which move through the exits.

## The steps

| Step | What the author gets                                   | Needs | Size   |
| ---- | ------------------------------------------------------ | ----- | ------ |
| 1    | `wait`                                                 | -     | small  |
| 2    | "a turn passes": a lamp which consumes its battery     | 1     | large  |
| 3    | "as soon as", and "turns in this status": finale, bomb | 2     | medium |
| 4    | Characters on fixed routes, who leave and arrive       | 2     | medium |
| 5    | Characters who wander or follow the hero               | 4     | medium |

Each step has its engine, builder, tests and documents, and leaves the product working: stop after each one, for the user to try it
and decide on the commit. The work can end after any step. Steps 3 and 4 can be swapped.

In each step: the part of `README.md`, `CHANGELOG.md` ("Unreleased") and `CLAUDE.md` about it. In step 1 save this plan as
`docs/plans/time.md`, and link it from the entry of `BACKLOG.md`, which step 5 removes. `FILE_FORMAT` stays 2: all that is new is optional.

---

## Step 1: `wait`

- `ZeroActionWait` extends `ZeroActionDo`, in the resolver of `zero-action-dispatch-executor.js`: always doable, "Time passes.". It can have
  consequences and possibilities as any verb. It takes a turn because it succeeds: `executeInput` does not change.
- `reserved.json`: new section `zeroActions` with `wait` (synonym `z`), and the aliases 待つ, 待って, まつ, まって. Add it to `ENGINE_WORDS` and to
  `reserved-words-model.js`. Message `time_passes` in both translations.
- Only new stories have it for now; older ones get it in step 2. A reserved synonym which the author already uses, such as `z`,
  stays as it is (`loadWord`).

**Tests** (`tests/time.test.cjs`): `wait` and `z` take a turn; a failure, `look` and a question do not; `take all` is one; a possibility can
forbid it; Japanese.

## Step 2: "a turn passes"

**Rules**

- After a successful action and `story.incActions()`, unless the action leads to a finale, all the rows are collected, all their
  conditions are checked, and then they are applied.
- Whose statuses count: all the things and characters, wherever they are and also if invisible; only the location where the hero is,
  also on the turn in which the hero enters.
- What entered its status in this same command is skipped: the lamp does not burn on the turn in which it is lit.
- A text is printed if its owner or its target can be seen before or after the change (`findNameable` of `names.js`), or if the owner
  is the hero or the location. The same for `increaseText` and `decreaseText`. Transitions and finales are always shown.
- Order: answer, location if the action changed it, texts of the events. The events happen after the description, which
  does not show them. If they change the location or move the hero, it is described again after their texts. Two transitions are shown one after the other.

**Engine**

- `consequence-types.js`: 12 types `time-{owner}-on-{target}` (`isTimed`, 56 in all), with the columns of the 0-actions, but `moment`
  (`"turn"`) instead of `ActionId`, and no `otherwiseText`. Created in `zero-action-consequences.js` and `variable-consequences.js`, registered in
  `aftertaste-adb.js`, saved by `entity-types.js`, which refuses an unknown `moment`. `moment` is the key for the inheritance.
- `actions/consequences.js`: reuse `findConsequences`, `planConsequences`, `applyConsequences`; the last one must also tell whose each text is, without
  changing what the verbs print. New `processing/execution/time.js` with `takeSnapshot()`, called before the command,
  and `passTurn(snapshot)` → `{ texts, refresh, transitions, finale }`. Only what was active before the command applies.
- `brew/ui/terminal.js`: call it in `executeInput`, print in `consumeResults`, outside `steps`; `fillValues`, `knowledge.read`, `storyAnswers`.
- Older stories get `wait` with their first timed consequence: `TIME_WORDS` and `addReservedWords`.

**Builder**

- `EditStatusConsequencesForm.svelte`: group "Without a command" in the list of the actions, without "Otherwise, answer"; summaries.
- `pending-changes.svelte.js`: `moment` in the key, in `getConsequenceType`, in `toConsequenceRow` and in the negated rows.
- `EditAutomaticVariableForm.svelte`: the note on `turns` mentions `wait`.

**Tests**: the lamp consumes `battery`, but not when it is lit; silent in another room or in a closed chest; gas in a location; order of the
texts; two transitions; inheritance and negation; save, load, restart, undo; an older story gets `wait` and keeps its own `z`. Web
(`tests/web/time.spec.js`): the author writes the lamp, saves, reopens the form and plays it, also while debugging.

## Step 3: "as soon as" and "turns in this status"

- `moment: "change"`: after the events of the turn, applies the rows which are active now and were not before the command. Active means: in the
  effective status of the owner, with all the conditions true. Repeats while new ones become active, each row at most once per command, and
  stops at a finale. The snapshot of `time.js` has it too, so nothing new is saved.
- It needs at least one condition, and `checkRules` refuses `random`, `chance` and random values in its conditions, which would become true by
  chance. Random effects are allowed.
- A status with its own "as soon as" replaces all the inherited ones: say it in `README.md`, because of the health of the hero.
- `statusTurn` on `Thing`, `Location`, `Character`: when the status last changed, null is 0. Only the consequences set it, if the status really
  changes: `story.turns + 1` during an action, `story.turns` in the events. `toDelta` copies it already, `applyDelta` must read it.
- Condition `status-turns`, "turns in this status", only for the timed consequences (`isOnlyTimed`, as `isOnlyReceived`): = 20 for a bomb.
- Builder: the second choice in the group, incomplete without conditions; `ConditionList.svelte` shows only what is allowed.

**Tests**: happens once, and again after it was false; chains; stops at a finale; the lamp goes out on the same turn in which the battery ends;
a status just entered; `status-turns` after loading; what is refused. Web: the form, and the lamp in the game.

## Step 4: characters on fixed routes

- Condition `character`, `{ CharacterId, operator: "in"|"not-in", LocationId }`, for all the consequences. A route is a consequence for each step: "if the
  guard is in the hall, moves to the kitchen". As the conditions are checked first, there is one step per turn.
- A character in a condition cannot be deleted: `runOperations` of `entity-writer.js` must also check the deleted characters.
- When a visible character moves: from the place of the hero `afterText` or "The guard leaves."; to it the new `arrivalText` or "A
  guard arrives."; elsewhere nothing. Messages `character_leaves` and `character_arrives` in both translations.
- `arrivalText` in the timed types on a character, in `TEXT_FIELDS` and in `entity-search.js`.
- Builder: `ThingPlaceFields.svelte` becomes `PlaceFields.svelte`, for a thing or a character, "Add condition on a character", "Text when it leaves" and "Text when it arrives".

**Tests**: a route, the four texts, an invisible character, the deletion, the rename of a variable in `arrivalText`. Web: the author writes the
guard, and follows it on the map while debugging.

## Step 5: wandering and following

- Fields of the timed types on a character: `movement` (`null`, `"wander"`, `"follow"`), instead of `ToLocationId`, and `within`, a list of location ids
  or `null`: replace it, never change it. Refused for the hero. A location in `within` cannot be deleted (`checkNoConditionOn`).
- New `brew/engine/adb/movement.js`, pure functions on plain rows. The exits are those of `LocationXLocation.findAllByFromStatus`: closed ones,
  and those which need a verb other than `go`, stop a character. `wander` chooses one of the distinct destinations; `follow` does one step of the
  shortest path to the hero. Only the locations of the list can be entered.
- If it cannot move, its texts are not printed, and the other effects of the row happen anyway.
- Builder: "Wanders through the exits" and "Follows the main character" in "Moves to", then "Only in these locations".
- Remove the entry of `BACKLOG.md`.

**Tests**: closed exits, verbs, the list, no way, the hero already here, a companion which arrives after the hero. Web: the form.

---

## Verification

After each step, only its new tests, on stories made with `create-new-story`:

- `nvm use && node --test tests/time.test.cjs`
- `nvm use && npm run build`, unless `npm run watch` is running, then `nvm use && npx playwright test tests/web/time.spec.js`
- by hand on `http://localhost:5500`: the example of the step, in the builder and in the game

The full suites are left to the user, or to `npm version`.
