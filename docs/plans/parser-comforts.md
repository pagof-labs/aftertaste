# Parser comforts: articles, `x me`, `help`, lists, sequences, `transcript`

Status: all the steps done on 2027-01-02.

## Context

Seven entries of `BACKLOG.md` are about what a player of Zork-like games expects and does not find: "a amulet" and "a water" in the
lists, `help` and `x me` not understood, only one thing and one command per line, `all` not usable with containers, and no way
to know what the testers typed. They touch the same few files (parser, executors, terminal), so they are planned together.

**Decided with the user**

- Article: **one field "Article / Quantifier"** of the thing, with an automatic value. There is no "Uncountable" attribute.
- Rest of a line: **dropped only after an error**. It goes on after the answer to a question, and after a transition.
- `take key and lamp` takes **one turn**, as `take all`. `take key. take lamp` takes two.
- "and" before a verb starts a new command: `take feed and throw it in the pond` takes **two turns**, one for each verb.
- Transcript: **always recorded**; `transcript` saves it, and the start page has a button for it after the game closes.

**Assumed** (to be corrected if wrong)

- `help` is a fixed text of the engine, in both languages; the author cannot change it.
- `help` and `transcript` are special words of `input-parser.js`, as `again`: they work in older stories, and a word of the author with
  the same text comes first. They take no turn.
- Everything also works in Japanese stories.

**Not included**: `take all except lamp`; lists as the second name
(`unlock door with key and pick`); `undo`.

## The steps

| Step | What the player or the author gets                       | Needs | Size   |
| ---- | -------------------------------------------------------- | ----- | ------ |
| 1    | "an amulet", "some water", "an hour"                     | -     | small  |
| 2    | `x me`                                                   | -     | small  |
| 3    | `help`                                                   | -     | small  |
| 4    | `put all in chest`, `take all from chest`                | -     | medium |
| 5    | `take key and lamp`, `take key, lamp and rope`           | 4     | medium |
| 6    | `take lamp. look`, `take lamp then look`, `take lamp and look` | 5 | large  |
| 7    | `transcript`, and the button at the end                  | 3     | medium |

Each step has its engine, page, tests and documents and leaves the product working: **stop after each one**, for the user to try
it. Commit only when asked.

### Step 1: article

- `Thing` gets two optional columns: `article` (text, null = automatic) and `noArticle` (boolean, as `LocationStatus.noImage`). An empty
  string cannot mean "none", because the entity table saves it as the default. Missing = automatic: `FILE_FORMAT` stays the same.
- New pure module `aftertaste/brew/engine/utils/articles.js`, shared with the page: `noArticle` → only the name; `article` → that text
  and the name; otherwise nothing if `plural` or Japanese, "an" before a, e, i, o, u, else "a".
- `Thing.prototype.getListCanonical` (`adb/entities/thing.js`) uses it: it is the only place which adds an article, so the descriptions,
  the inventory and the contents follow. The translation `_single_indeterminate_article` becomes one key for "a" and one for "an".
- `entity-types.js`: the two fields in `thing.fields`, `article` trimmed in `beforeSave`.
- `EditThingForm.svelte`: field "Article / Quantifier" and checkbox "None" near "Plural", with the result under them
  ("You see: some water"), inside `ReadOnlyWhileLive`.
- "the" in the replies ("You take the water") does not change.

### Step 2: `x me`

- `SPECIAL_WORDS` gets `me`: `me`, `myself`; `自分`, `私`, `わたし`. `_resolveNames` turns it into a name with the main character as `chosen`.
- `findCandidates` (`names.js`) returns the main character when it is the `chosen` one, also if it is not visible, as it usually is.
- The replies say "yourself" / `自分` and never the name, which the player may not know: override in `nameText`. It does not become "it".
- An empty description gives a message of the engine ("You look the same as ever.").
- With the other verbs the consequences on the main character apply, otherwise "You can't do that.".

### Step 3: `help`

- `InputParser.parse` recognizes the special words `help` / `ヘルプ`, `使い方` and returns a new `HelpExecutor`, as it does for `again`.
- `executeInput` (`brew/ui/terminal.js`) decides what is a command from `executor.prefix` and reads its name from the word. Move both to the
  executor (`builtInName`), so that the special commands take no turn and have the right `builtIn` in the live mode.
- The text goes in both `translations/*.json`: moving, examining, taking, `inventory`, `look`, `wait`, `again`, `save` and `load`; steps
  4-7 add their lines. `knowledge.read` must not get it, or its examples would reveal names: same flag as `hasUnknownWords`.

### Step 4: `all` with the containers

- Generalize `AllActionExecutor`: the loop on the steps, with its interruptions, goes in a base class `StepsExecutor`. A subclass gives the
  word map and the executor class of each step, and keeps checking each thing just before its turn.
- `take all from chest`: what is visible and takeable directly in the container, with `OneActionFromTake`. Its `resolveContainer`
  runs once before the loop, so a closed, unreachable or ambiguous container gives its normal answer.
- `put all in chest`: what is droppable directly in the inventory, except the container itself and what contains it, with
  `TwoActionPut`. The container is resolved and checked once here too.
- The amounts of the variables come after the things, with `quantity: ALL` and `fromId`, as now.
- Nothing to move: "There is nothing in the chest." (`contents_*_empty`), `you_cant_take_from`, or a new `nothing_to_put`. Update the
  text of `not_with_all`, which says "take or drop everything".
- `_parseAll` accepts the new shapes. In Japanese `箱から全部取る` and `箱に全部入れる`; in `全部箱に入れる` the quantity must not become the one of
  the box (`_addJapaneseQuantity`).

### Step 5: more things in one command

- `and` and `,` (Japanese: `と` and `、` between two names) join names, only where the first name goes, with any verb of one or two
  names. The tokenizer looks for the known names first, so "salt and pepper" stays one thing. In Japanese `と` joins only if a name
  and then `を` follow: in `商人と話す` it stays the particle of the supplement.
- New `ListActionExecutor`, a `StepsExecutor` with one step for each name and the normal executors: same answers as the separate
  commands, one turn, and it stops at the first failure, transition, finale or change of place.
- **Questions come first**: before the first step, each name is resolved without executing anything, also `resolveAmount` ("How many?"). If one
  asks something, that question is the result and the answer runs the list again. So nothing is done twice, and no turn is lost.
- An unknown word refuses the whole command, as now.

### Step 6: more commands in one line

- New `processing/parsing/command-line.js`: splits a line at `.`, `;` and `then` (`and then`, `, then`), or at `。`. `then` does not split
  inside a known name or if the story has that word. The names cannot have dots. `look.` with a final dot works too.
- `and` and `,` split too if what follows is a verb, a command or a direction, also with more than one word (`pick up`); before a name they
  make a list (step 5). The known names come first, as for `then`. `it` is then the thing of the previous command: `take feed and
  throw it in the pond`. If the word after "and" is unknown it counts as a name, and the whole command is refused before
  anything is done. Only in English: in Japanese the commands are separated by `。`.
- `Terminal` keeps the commands still to do. A new `nextInput()` replaces `openInput()` in `consumeResults` and after a transition: it
  runs the next one, or opens the prompt. Each one goes through `executeInput` and `consumeResults`, so turns, events, `chance`
  and pictures work as if it was typed. From the second on, it prints `> open door` first.

| After a command                              | The rest of the line                                             |
| -------------------------------------------- | ---------------------------------------------------------------- |
| success                                      | goes on                                                          |
| error, or not understood, or a failed step   | dropped                                                          |
| question                                     | waits; the answer goes on with it, another command drops it      |
| transition                                   | goes on after its last page                                      |
| `save`                                       | goes on when the file is saved; dropped if the player cancels    |
| finale, `quit`, `restart`, `load`, `recover` | dropped                                                          |

- What is typed after an answer (`the big one. look`) runs before the rest which was waiting.
- Live mode: one line is **one** `command-result`, sent when the game waits again, and `success` only if all its commands
  succeeded. `commandDone` is then called at the end of the line, or at the first error. `save` in a line is left out of the recorded
  text, because a script cannot run it. Check `game-watch.js` and `script-runner.svelte.js`.

### Step 7: `transcript`

- The page records, because it already receives all that is printed and removed: new `web/game/transcript.js`, which follows
  `terminal-print` and `terminal-pull` of `app.js`. Thus "(Press ENTER to continue)" and the loading frames are not in it.
- A new channel `start-transcript` (title, versions of the story and of Aftertaste, file name) empties it when a story opens: not at its end, nor with
  `restart` or `load`, which continue the same one.
- Special word `transcript` / `トランスクリプト`: as `CommandSave`, it closes the prompt and calls `invokeWeb("save-transcript")`, which uses
  `saveToFile` (`web/common/file-save.js`) with `<story>-transcript.txt`. Replies "Transcript saved." or "aborted".
- `index.html`: button "Save transcript" in the start view, hidden until a game has been closed. It works in the packaged games too, next to "Play again"
  (`createGamePage` replaces the other two buttons by their exact text: do not change them).
- Add `transcript` to `NOT_RECORDED` of the script runner.
- Nothing leaves the browser: it is only in memory, and is lost if the page is closed.

## Documents, in each step

- `CHANGELOG.md` under "Unreleased", `README.md` ("What you can type", "Commands", and the form of the thing), `JAPANESE.md`.
- `BACKLOG.md`: remove the entry. `CLAUDE.md`: articles (1), special commands (3), `StepsExecutor` (4), the rest of the line and `nextInput` (6), the
  transcript (7).
- Save this plan as `docs/plans/parser-comforts.md` at the start, with its status, as the previous ones.

## Verification

Only the new tests, each command starting with `nvm use &&`. They use only the `test*.zip` stories, or a new one.

- **Engine** (`node --test --test-name-pattern=... tests/<file>.test.cjs`)
  1. automatic, custom and missing article, plural, in the description, the inventory and a container; Japanese without articles
  2. `x me` with an invisible main character, without a description, and when the story has a word "me"
  3. `help` takes no turn, reveals no name, and a verb "help" of the author comes first
  4. both shapes, with a closed container, an empty one, the container among the things, and amounts; Japanese orders
  5. a list takes one turn; "salt and pepper"; an ambiguous second name asks before anything moves; stops at a failure
  6. a row of tests for the table above; "and" before a verb, a direction, a name and an unknown word, with "it"; turns counted for each command; one `command-result` for each line
  7. the channels (`tests/channels.test.cjs`, which covers every new one)
- **Web** (`npx playwright test tests/web/<file>.spec.js -g ...`, after the build): the field of the article with undo; the downloaded
  transcript has the commands and not the "press ENTER" lines; the button appears after a finale and not before the first game;
  a script with a line of two commands.
- **By hand**, on `http://localhost:5500`: a short game in English and one in Japanese after each step.
- The whole suites only when the user asks, or with `npm version`. Steps 4 to 6 change shared code of the executors and of the
  terminal: suggest `npm test` to the user after each of them.
