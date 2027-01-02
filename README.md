# Aftertaste

"A game is a voluntary effort to overcome unnecessary obstacles." Bernard Suits

Aftertaste is an engine for text adventures, with a graphical editor to write them. The player reads the descriptions of
places, things and characters, and types what the main character does: `take the big hammer`, `go north`,
`hit window with hammer`. Stories can be written (and played, accordingly) in English or in Japanese.

Everything runs in the browser, without a server which keeps data. A story is a `.zip` file, and a saved game is a
`.save` file: you keep both on your computer. A game can also be [published with its story](#publishing-a-game): then the
player has only the saved games to keep.

| Page           | What it is                             | Read                        |
| -------------- | -------------------------------------- | --------------------------- |
| `index.html`   | The game                               | [For players](#for-players) |
| `builder.html` | The builder, where stories are written | [For authors](#for-authors) |

To run them from the source code, see [Getting started](#getting-started). What changed in each version is in the
[changelog](CHANGELOG.md).

# For players

Open the game, choose "Load story from .zip file...", and press ENTER to read the introduction. A game published with its
story has no such button, and starts by itself. Then type your actions:

```
> examine tools
You examine the tools.
Quite a vast inventory of tools rest within the toolshed, each one bearing the scars of use. Two in particular, a big
hammer and a smaller one, attract your attention.
> take big hammer
You take the big hammer.
> hit window with big hammer
You hit the window with the big hammer.
Your hit shatters the glass.
```

A story to try is [test.zip](resources/brew/stories/test.zip).

## What you can type

| Sentence                                       | Examples                                     |
| ---------------------------------------------- | -------------------------------------------- |
| A direction, alone or with a verb of movement  | `north`, `go north`, `fly up`                |
| A verb and a name                              | `examine door`, `take key`                   |
| A verb, a name, a preposition and another name | `unlock door with key`, `give hammer to imp` |
| More names, for the same verb                  | `take key and lamp`, `drop key, lamp, ring`  |
| More commands                                  | `take key. go north`, `take key and go north` |
| `take` or `drop`, with `all` or `everything`   | `take all`, `drop everything`                |
| `put` or `take`, with what contains the thing  | `put lamp in chest`, `take lamp from chest`  |
| The same with `all`                            | `put all in chest`, `take all from chest`    |
| A verb alone                                   | `wait`                                       |
| A number before what can be counted            | `take 5 coins`, `give 5 coins to merchant`   |

- The directions are `north`, `northeast`, `east`, `southeast`, `south`, `southwest`, `west`, `northwest`, `up` and
  `down`, or `n`, `ne`, `e`, `se`, `s`, `sw`, `w`, `nw`, `u` and `d`.
- Every story understands `examine` (`x`, `ex`), `take` (`get`, `pick`, `pick up`), `drop`, `open`, `close` (`shut`),
  `go` (`walk`, `run`, `move`) and `fly`. Each story adds its own verbs.
- `wait`, or `z`, lets a turn pass without doing anything. An older story gets it with its first consequence [of time](#time).
- `take lamp` also takes the lamp from an open chest, and `drop` and `put` also work with what is in a bag that you carry. To
  put a thing somewhere you must have it.
- `take coins` takes all those which are here, and `take coin` only one. With `drop coins`, `put` and `give` the game asks how many:
  answer with a number, or with `all`.
- Upper and lower case are the same: `Take Key` works like `take key`.
- Words such as `the`, `a` and `please` are ignored.
- `it`, or `them`, is the last thing, character or place which a command was about: `examine key`, and then `take it`.
- A dot, `;`, `then`, or `and` before a verb start another command: `take lamp, look then go north`. Each one takes its turn, but
  `take key and lamp` is only one command. If one fails the next ones are ignored. They wait if the game asks something, and go
  on after your answer.
- `me`, or `myself`, is the character that you play: `examine me`.
- `again`, or `g`, repeats the last command.
- The up and down arrows show again the commands which you have typed, to change them or to repeat them with ENTER.
- If a name can mean more than one thing, the game asks which one. Answer with what makes the difference, such as `big` or
  `I mean the big one`, or type another command. If the game does not understand the answer, try again.
  In the older stories, two things with the same name can also be called with the place they come from: `examine garden door`.
- The game understands the name of a thing, a character or a place only after you have seen it, or read about it. Before, it
  answers "I don't know what you're talking about.", as with any name which does not exist.
- If the game does not know a verb, it tells you which one: try another one.
- `examine` also works with characters, and with the name of the place where you are.
- In a dark place you can see nothing without a light, and use only what you carry. What you drop there is hard to find again.
- The picture of a place disappears at your next command, to leave more room for the text. `look` shows it again.

In a Japanese story, see [Playing in Japanese](JAPANESE.md).

## Commands

| Command     | Short form       | What it does                                                             |
| ----------- | ---------------- | ------------------------------------------------------------------------ |
| `look`      | `l`              | Describes again the place where you are, and shows its picture           |
| `inventory` | `i`              | Lists what you own, and values such as your money                        |
| `memory`    | `m`              | Lists the texts that you have read. `memory 1` shows the first one again |
| `score`     |                  | Shows your score and the turns, if the story has a score                 |
| `stats`     |                  | Shows the actions, the places visited and the time played                |
| `help`      | `?`              | Explains how to play, in a few lines                                     |
| `save`      |                  | Saves the game in a `.save` file                                         |
| `transcript` |                 | Saves in a text file all that you typed and read                         |
| `load`      |                  | Loads a `.save` file. Open its story first                               |
| `restart`   |                  | Starts the story again                                                   |
| `quit`      | `q`, `exit`      | Closes the story                                                         |

Nothing is saved automatically: use `save` before closing the page. A saved game works only with the story it comes from.
If the author changes the story too much, older saved games are refused.

The transcript starts with the intro of the story, and goes on after `restart` and `load`. When the game is over, the start page has the
button "Save transcript", until you open another story. Send it to the author, for example, to show what you tried. It stays in
the page, which sends it to nobody: if you close the page without saving it, it is lost.

# For authors

## The first story

1. Open the builder and choose "Story" > "New story". It contains a location with a can of beer,
   a main character and an introduction.
2. Edit the story in the two tabs on the left: the map of the locations, and the folders with everything in the story. The
   "Edit" button next to the title opens the title, author, language, introduction and main character.
   Ctrl+Z undoes the last change, and Ctrl+Shift+Z does it again (Cmd on macOS). While a form is open, or in a text field,
   they work on the text you are typing. Loading a story forgets the changes which could be undone.
3. Choose "Story" > "Play" to try it in another tab, or "Debug" to see [what happens inside it](#debugging-a-story).
   Both always use the same tab, as long as it is open.
4. Choose "Story" > "Save" to save it in a `.zip` file. The first time it asks for the file, and then it updates the same
   one: use "Save as..." to choose another. **The builder does not save the story by itself.** Until you do it, the changes
   are only in the page, and the navigation bar shows a warning and a "Save" button. Only some browsers, such as Chrome
   and Edge, let the page write in your files: the others download a new file each time.

The stories in [resources/brew/stories](resources/brew/stories/) are examples: load them with "Story" > "Load from .zip".

| Story                   | What it shows                                                           |
| ----------------------- | ----------------------------------------------------------------------- |
| `test.zip`              | A short adventure which uses most of the features, also the status line |
| `test_ja.zip`           | A story in Japanese                                                     |
| `test-presence.zip`     | Characters whose name is not known at first                             |
| `test-consequences.zip` | The types of consequences, a variable and a chest                       |
| `test-map.zip`          | All the kinds of exits, on the map of the builder                       |
| `test-map-large.zip`    | A map with 300 locations on three layers                                |

## What a story is made of

- **Locations** are the places. They are connected by directions, and contain things and characters.
- **Things** are the objects. Each one is in a location, in the inventory of a character, or in another thing: see
  [Containers](#containers). A thing can be visible, takeable and droppable, and its name can be plural. In the lists of the game it
  has the article "a" or "an", or none if it is plural: write another one in "Article / Quantifier", such as `some` for water or `an`
  for an hour, or choose "No article".
- **Characters** have an inventory. One of them is the main character, moved by the player, who reads its
  description with `examine me`.
- **Words** are what the player can type: names, verbs, prepositions. The word of a location, a thing or a character is created
  with it, and follows it when it is renamed or deleted.
- **Text groups** are longer texts, divided in pages: the introduction, the transitions and the finales. The
  player sees their names in the list of `memory`.
- **Variables** are numbers of the story, such as the money or a score: see [Variables](#variables).

The name of a location, a thing or a character is exactly what the player types. Names have no dots, which become spaces. Two
things cannot have the same name, nor two locations or two characters, but a thing and a location can: in the garden,
`examine toolshed` can describe the thing `toolshed`, and inside it the location. If two locations have a door, call them for
example `wooden door` and `iron door`, and add the synonym `door` to both: the game asks which one, if both are there.

## Statuses

Every location, thing and character has one or more **statuses**, and is in one of them at any time. A door can be
`initial` (closed) or `open`. The status decides what the player reads and what can happen, so a story moves on by changing
statuses. The first one is always called `initial`.

| A status of a | contains                                                                   |
| ------------- | -------------------------------------------------------------------------- |
| location      | description, image, directions, actions, possibilities, transition, finale |
| thing         | description, actions, possibilities, [contents](#containers)               |
| character     | description, brief, names, actions, possibilities, transition, finale      |

- **Directions** say where each exit leads. An exit can require a verb, for example `fly`. The builder also adds the way
  back, unless you turn this off in "Preferences". An exit which leads to its own location has no way back.
  The **feedback** of a direction is what the game says if the player cannot go there: because there is no exit, or because
  it requires a verb which the player did not use. If it is empty, the game has its own message.
- A **transition** is a text group shown once, when the main character is in that status or location. The player can read
  it again with `memory`.
- A **finale** is a text group which ends the story.
- To create the text group of a transition or of a finale, choose "New text group…" in its list and type the name. It is
  created when you save the form, without texts: open it to write them.
- The **image** is an SVG file, drawn by the game with pixels, unless you choose
  [other types of images](#the-style-of-the-game) in the story. In the drawn ones only the outlines of paths, lines, polylines, polygons,
  rectangles, circles and ellipses are visible, not what fills them: convert texts to paths, and give a stroke to what must be
  visible. A fill does not hide what is behind it: use a clip path (`clip-path`) for that. "Download Image" saves the one
  which is shown, for example to edit it in another program.

### What a status inherits

You do not have to repeat in each status what does not change: the other statuses inherit the **image**, the **directions**,
the **actions** and the **possibilities** of the `initial` one, and what the player can do with the
[contents](#containers). If you change them in `initial`, they change also there.
Descriptions, transitions and finales are not inherited.

The builder shows what a status inherits, marked as "Inherited". For each item you can:

- **override** it: the status has its own instead. Choose another image or another exit, or "Override" a possibility or an
  action
- **negate** it: the status has none. An exit is negated with "No exit" in its list, and can still have
  its own feedback. The others are negated with "Negate"
- **restore** it, with "Restore inherited", or by choosing the inherited location in the list of an exit.

Some details about the actions:

- An action is inherited, overridden or negated with all its consequences. As soon as a status has its own consequence for
  `open`, it does not inherit any other of `open`.
- A consequence which changes "this" changes the status which inherits it. So a door which is `open` inherits also the
  action "open" of `initial`: negate it there, or the player can open it again.
- With two names, as in `unlock door with key`, only the first one inherits. The second one can be in "Any status", or must be in
  the status written in the action. An action for a specific status, such as "key (rusty)", replaces the one for "key (any
  status)". But if the door has its own action for "key (any status)" in its current status, it does not inherit any other
  with the same verb and the key.
- If you negate `examine`, `take` or `drop`, the player can still do it, but without consequences. To forbid a verb use a
  [possibility](#possibilities).

## The style of the game

"Style of the game", at the end of the panel of the story, decides how the story looks for all its players. A preview shows the
result while you change it:

- **Font**: one of the three pixel fonts of Aftertaste, or one of the device of the player, such as Georgia. If a device does not
  have it, the game uses a similar one.
- **Color theme**: the colors of the page, the texts, the status line and the pictures. "Manage themes" shows all the themes, and
  creates your own.
- **Images**: SVG drawn with pixels, or images as they are, which can be PNG, JPG, GIF, WebP, BMP or SVG. The latter are scaled to
  800x450, and the small ones keep hard pixels. An image with other proportions, or with transparent parts, shows the color
  "Picture background" behind it.

"Preferences" has the font and the color theme of the new stories.

### Your color themes

"Manage themes" opens a panel with the themes, their colors and a preview. You can try the preview with any font, which is not a part of
the theme. The ready-made themes cannot be changed: "Duplicate" creates a theme of yours with the same colors. Change its name
and its colors, save it, and choose it with "Use in the story", or "Use for the new stories" if you come from the preferences.

- Your themes are in the browser, like the preferences. Export them to a file to keep a copy, or to import them in another
  browser or give them to someone else.
- Each story has its own copy of its theme: if you change or delete a theme, the stories which have it stay as they are. Only the story
  which is open in the form follows its theme, until you close the form without saving it.
- If the copy of a story is different from your theme, or you do not have that theme, it is in "Only in this story". "Add to my
  themes" makes it one of yours.

## Connecting the locations

To connect a location to another one, open its form, and choose where each exit leads in the "Directions"
section of a status. The other location does not have to exist yet:

1. In the list of a direction, choose "New location…" and type its name. Enter confirms it, and Esc goes back to the
   previous choice.
2. If needed, choose the same name also in other directions, or correct it with "Rename".
3. Save the form. The new location is created together with the exit and its way back, in the folder of the location that
   you are editing. It has an empty `initial` status: open its form to describe it.

You can do the same from [the map](#the-map-of-the-locations), without opening the form.

If you close the form without saving, nothing is created. Two locations cannot have the same name.

The button with the name of a direction, such as `N`, opens the location where the exit leads, in place of the current one.
While the "Directions" section is closed, a small compass in its title has the same buttons, as arrows.

## The map of the locations

The last tab of the builder shows all the locations and their exits. Click the name of a location to open its form.

- **Exits**: click one of the small squares on the border of a location to add an exit in that direction, or to edit or
  remove the one which is there. `up` is on the top side near `northeast`, and `down` on the bottom side near `southwest`.
  For a new location, choose "New location…", type its name and press Enter. An exit is changed only in the status which you
  choose, and in those which [inherit](#what-a-status-inherits) it: at the beginning it is `initial`, or another one if only
  that has the exit. "Remove" negates an exit which is inherited. A warning says if the way back would
  replace another exit of the other location. "Go to" shows the location where the exit leads.
- **Positions**: a new location appears next to the one it is connected to, in the direction of the exit, or further away if
  the place is taken. Drag it to move it: the story remembers where it is. A location without connections moves next to the
  first one you connect it to, unless you have dragged it. To move many locations together, hold Shift and
  drag to draw a rectangle which touches them, then drag the rectangle around them. Click, or press Escape, to deselect
  them. The positions do not change the game.
- **Layers**: a new location which is created with `up` or `down` is on another layer. The map shows one layer at a
  time, with the locations just above and below faded, without the lines between them. To see two above and two below,
  turn on "Show two layers above and below in the location map, instead of one" in "Preferences". To see only the
  locations where the exits of the current layer lead, which are always shown, turn off "Other layers" at the top.
  Change the layer with the arrows at the top, or by going to a location on another layer. The layer of a location is
  chosen when it is placed. To change it, choose "Move up one layer" or "Move down one layer" in its menu, the button
  `⋮`: if the place is taken there, the location goes to the nearest free one. Its exits do not change. Layer 0 is
  always the one of the main character.
- **Lines**: a grey line is an exit which exists in all the statuses of the location. The others have the colors of the
  statuses in which they exist. A line with an arrow has no way back, and a circle is an exit to the same location. The
  exits `up` and `down` to another layer are short lines. Move the mouse over a line to highlight the location where it
  leads, and click to go there: the half near a location leads to the other one.
- **Verbs**: a badge at the start of a line is the verb which the exit requires, such as `fly`. Its dots have the colors
  of the statuses in which the verb is required, and there are none if it is in all of them. `go` is not shown, because
  the player can type just the direction.
- **Statuses**: move the mouse over a status to highlight its exits and the locations where they lead.
- **Things and characters**: the buttons under the name of a location open their lists. In the one of the things, the
  containers have inside what they contain, and the characters what they carry, also [amounts](#amounts-which-can-be-taken).

When a story is loaded, the map shows the location of the main character in the center. The buttons at the top right, under
those of the layers, zoom, fit in the window all the visible layers or only the current one, and go back to the location of
the main character. The last one searches the locations, the things and the characters by their names, notes, the texts of
their statuses and the variables which their consequences change or have as conditions: click on a result to go to its
location or to edit it. The story `test-map.zip` has an example of each kind of exit.

## Actions and consequences

In the "Consequences" section of a status you decide what happens when the player does something with that thing or
character, or uses a verb alone, such as `sleep`. Each consequence has:

- the **action**: a verb, alone or used with that thing or character, and for the verbs with two names also the
  preposition and the other thing or character, with its status
- the **target**: the thing, location or character which is affected, and the status in which it must be, or a
  [variable](#variables). Choose "Any
  status" if it does not matter: for example, reading a book can make a character visible whatever its status is
- the **effects**: a new status, a text, a transition or a finale. Things and characters can also move to a location, or
  become visible or invisible

An action can have many consequences. For example, "open" in the `initial` status of a door can change the door to `open`,
and also the location to a status which has an exit.

The file [consequence-types.txt](docs/consequence-types.txt) lists all the types of consequences, by action and by target, with
examples.

A verb used **alone** has the consequences of what surrounds the main character, in the current statuses:

- those of the current location, whose "Consequences" can only be verbs used alone
- those of the things in the inventory of the main character, also inside a thing which is there
- those of the main character. The other characters do not count.

If more than one of them has consequences for the same verb, they all happen.

To add a verb, create a word of one of these types:

| Type        | Verb                                 | Example                |
| ----------- | ------------------------------------ | ---------------------- |
| `_0_action` | without complements                  | `sleep`                |
| `_1_action` | with 1 complement                    | `read note`            |
| `_2_action` | with 2 complements and a preposition | `unlock door with key` |

You can also create it while you choose the action, here or in a [possibility](#possibilities): "New verb, no
complement…", "New verb, 1 complement…" and "New verb, 2 complements…" are in the list. It is created when you save the form.

- To add a **synonym**, open the original word, and choose or type the other one under "Synonyms of this word". You can
  also open the other word, and choose the original one under "This word is a synonym of". A synonym which you remove
  stays as a word of its own: delete it if you do not need it. A verb which has consequences cannot become a synonym,
  because they would not happen any more. Two names can have the same synonym: add it to each of them, or add both names
  in its form. For example, if `hammer` is a synonym of both `big hammer` and `small hammer`, the game asks which one
  the player means, but only when both are there. In the builder it is one word. A verb can be a synonym of only one.
- **Name of** says if a name is of a location, a thing, a character or a variable which can be taken: it can be of more than one. The names of the entities are
  already marked. For a synonym, choose among those of the original word.
- The **complement position** is where the first name must be: in the inventory, as for `drop`, or in the location, as for
  `take`. The **supplement position** is the same for the second name.
- New verbs of movement can only be synonyms of `go` and `fly`.

`take all` and `drop all` are like a command for each thing which is visible and can be taken or dropped, one after the
other, with its consequences. They stop at a transition or a finale, if the main character moves, or if a possibility forbids
the verb. `take all` also takes the things which no description mentions. `take all from chest` and `put all in chest` work in the same
way. So does a list, such as `take key and lamp`, which also stops at the first thing which fails.

`it`, `them`, `me`, `myself`, `all`, `everything`, `and`, `then`, `help`, `transcript`, `again`, `g` and, in an answer, `one` need no words. If a story has a word with one of
these texts, that word comes first.

## Containers

A thing can contain other things, such as a chest or a bag, or have them on top, such as a table. In its form, choose "Things go in
it" or "Things go on it" as "Container", and save. Then add the things with "Add thing" under "Contents", or choose the
container as the "Location" of a thing which already exists: for a chest it is called `chest contents`.

For a thing with others inside, "Contents" in each status says what the player can do with them:

| Contents                   | The player                                                                | Example      |
| -------------------------- | ------------------------------------------------------------------------- | ------------ |
| Hidden                     | does not know what is inside                                              | closed chest |
| Visible, but not reachable | reads what is inside and can examine it, but not take it or add something | glass case   |
| Reachable                  | can also take what is inside, and put other things there                  | open chest   |

What is on top of a thing can always be reached.

For example, a chest has the contents "Hidden" in `initial` and "Reachable" in `open`, and the action "open" which changes its
status to `open`. When the player opens it, the game adds the list of what is inside after your text. The descriptions of
the locations, `inventory` and `examine chest` list it too, so do not write it in your descriptions.

A container which is not takeable is not in the list "You see: ..." of its location, as any other thing which is not takeable. While
its contents are hidden, or if it is empty, `look` does not mention it: write in the description of the location that it is there,
but not if it is open or closed, which is for the descriptions of its own statuses.

- `put lamp in chest`, `put lamp on table` and `take lamp from chest` need no consequences, but can have them: `put` those of a
  verb with two names, and `take ... from` those of `take`. The player can put only what they carry and is droppable.
- `take all from chest` takes what is directly in the chest. `put all in chest` puts there what is directly in the inventory, but not
  a bag which contains the chest.
- The contents move with their container. In a bag which the player carries, they have the same effects as in the inventory: their
  [possibilities](#possibilities), and their actions with a verb used alone.
- A consequence can move a thing to a container. Nothing can be inside itself, and characters cannot be in a container.
- There is no limit on what a container can hold. To refuse a single thing, add a consequence of `put` which
  moves it elsewhere, for example back to the inventory, and says why.
- A container which is not empty cannot be deleted, or become a normal thing.
- An older story gets the verb `put` with its first container. If it already uses that word for something else, the form of the
  container says so.

The story `test-consequences.zip` has a chest which is unlocked with a key.

## Darkness

A status of a location can be dark: in its "Basic status information", choose "Dark" as "Light". A status of a thing or of a character
lights the place where it is if "Gives light" is "Yes". The other statuses inherit both from `initial`, unless you choose another value. In a dark location without a light:

- The player reads "It is pitch dark. You can't see anything." instead of the description, the things, the characters and the
  picture. To change it, write a "Description in the dark", for example to mention a sound, or where the exits are.
- They can use and drop what they carry, but examine nothing. To what is in the location, and to what is elsewhere, the answer is always
  "It's too dark to see.".
- The exits work, and so do the verbs used alone.
- The characters who arrive or leave are not announced. Who arrives is, if there is a light at the end of the turn, for example because
  they turn it on. The texts of what happens in the location are read.

For example, a cave is dark, and a lamp has the status `lit`, which gives light. An action "light" changes its status from `initial` to
`lit`. When the light appears or disappears, the location is described again.

- A lamp lights the location where it is, also if a character who is there carries it. In a container it does so only if its contents
  are not "Hidden". It must be visible, and so must the character.
- A character who gives light, such as a firefly, lights the location where it is. If it follows the player, it arrives after them: they
  read that it is dark, then that it arrives, and then the description.
- The main character can give light too, for example after drinking a potion.
- To light a lamp in the dark the player must carry it. Do not let them lose the only one: what is dropped in the dark can be found
  again only with another light.
- To make a lamp burn out, use [Time](#time) with the condition "turns in this status".

The condition "it is dark" makes the dark dangerous. For example, these consequences of the main character, with a variable `fear`, give
the player some turns to find a light:

| When       | Only if       | What happens                                                       |
| ---------- | ------------- | ------------------------------------------------------------------ |
| each turn  | it is dark    | adds 1 to `fear`, with the text "Something is breathing near you." |
| as soon as | `fear` ≥ 3    | the finale                                                         |
| as soon as | it is lit     | sets `fear` to 0                                                   |

"It is dark" is false when there is a light. To decide if a light is needed, whatever lights are there, use the condition "its location
needs a light". It checks the "Light" of the location where the thing or the character with the consequence is, and not where the hero
is. For example, write these in the status `initial` of a guard who walks around, and has another status `torch on` which gives light:

| When       | Only if                            | What happens                              |
| ---------- | ---------------------------------- | ----------------------------------------- |
| as soon as | its location needs a light         | this changes from `initial` to `torch on` |
| as soon as | its location does not need a light | this changes from `torch on` to `initial` |

With "it is dark" and "it is lit" the torch would go on and off, because it makes the place lit itself. "As soon as" ignores
the conditions which are already true when the story starts: if the guard starts in a dark location, make `initial` the status which gives
light, and add `torch off` for the other places.

The turn in which the player enters counts, also if a character who gives light arrives in the same turn.

## Variables

A variable is a whole number which changes during the game, such as `money`. To create one, choose "Add variable" in the menu of
"other entities", or "New variable…" in the form of a consequence. Its name can only have letters, digits and `_`. A game starts
with the initial value, which is 0 if you do not choose another one.

- **Change it**: add a consequence with the target "variable", which adds a number, subtracts it, or sets the variable to it.
- **Require it**: "Add condition on a variable" makes a consequence happen only if it has, for example, a value of at least 10. If
  there are more [conditions](#conditions), all of them must be true: for a range, add "at least 5" and "at most 10".
- **Show it**: write `{money}` in a description, in the text of a consequence or of a possibility, or in a text group. The game
  writes the value there. If you rename the variable, the texts change too.
- **Show words instead of the number**: "Add words" in the form of the variable gives words to a range of values, such as "dying"
  from 0 to 20 and "wounded" from 21 to 60. Write `{health:word}` to show them: "You are {health:word} ({health}/100)." An
  empty end of a range means no limit. A value without words shows its number.
- **List it in the inventory**: write "Text in the inventory" in the form of the variable, such as `{money} gold coins`. The
  command `inventory` lists it after the things: "You currently own: a lamp, 15 gold coins." You can hide it when the value is 0.
  It is only a text, unless the player can [take and drop it](#amounts-which-can-be-taken).
- **Tell the player when it changes**: write "Text when it increases" and "Text when it decreases" in the form of the variable,
  such as `Your score has gone up by {score:change} points.` The game prints it after the other texts of a command whose consequences
  change the value, so you do not write it in each consequence. `{score:change}` is the difference, without a sign, and works only
  in these two texts. If a command changes the variable more than once, the game prints only the total. `take`, `drop`, `put`
  and `give` already say how many are moved, so the amount which they move is not counted.
- **Always show it**: the panel of the story has the three texts of the status line, which the player always sees above the
  picture: on the left, in the center and on the right. For example, `Score: {score}/100`. "Insert variable" writes a name at the
  cursor. If the texts are all empty, there is no status line.

For example, `buy sword` can have two consequences: one changes the status of the sword to `sold`, and the other subtracts 10
from `money`, with the text "You have {money} coins left.". Both need the condition "`money` at least 10". To add the
second one, choose "Add with same conditions": the form shows them together. Write "Otherwise, answer" in only one of them.
"Edit conditions" changes the conditions of all of them at once.

The form of a variable shows what uses it. A variable which is used by a consequence cannot be deleted. The values are in the saved games.

### Amounts which can be taken

Choose "The player can take and drop it" in the form of a variable, such as `money`, and write what the player types: `coins`, and
`coin` for only one. To add synonyms, open the word `coins`. Then these commands work, without consequences:

- `take 5 coins`, `take coins from chest`, `drop 5 coins`, `put 5 coins in chest`, and also `take all` and `drop all`
- the value is what the main character carries. "Add amount in a location" says how many there are elsewhere at the beginning, also
  in the inventory of a character or in a container, such as `chest contents`
- "Text in the inventory", such as `{money} gold coins`, describes the amount in each place: "You see: a lamp, 5 gold coins." You
  can write another text for only one: `a gold coin`

What is in a carried purse is not in the value, so the conditions on the variable do not count it until the player takes it out.

To accept `give 5 coins to merchant`, add a consequence to a status of the merchant, and choose "give" under "... a variable to
this". Without one, the game answers "You can't do that." and the coins stay where they are. "Add condition on the amount" sets a
price: with "amount received at least 5", and "It costs 5 coins." as "Otherwise, answer", fewer coins are refused. The coins go to
the inventory of the merchant, all of them: the change, if any, is for another consequence. The player cannot take them back.

A container can have the same consequences with `put`, such as a slot machine with `put coin in slot`. Without one, it just contains
the coins.

A consequence can also change the amount in a place: choose it under "Where". It never goes below 0, and that place cannot be
deleted. `take` and `drop` have no consequences for a variable.

An older story gets the verb `give` with its first variable of this kind, unless it uses that word for something else: the form of
the variable says so. `give` with a thing does only what its consequences say, as any other verb.

### Automatic variables

The game computes these variables. They are in the lists of the conditions and of the status line, and no consequence can
change them:

- `location` is the place where the hero is. A condition chooses it from a list, and `{location}` writes its name.
- `turns` is the number of actions which succeeded, as in `stats`. Commands such as `look` and `inventory` do not count, and
  `wait` does. A condition does not count the action which is being done, but the texts printed after it do.
- `chance` is a random number from 1 to 60, new for each command: see [Random numbers](#random-numbers). Its form can change
  the maximum, for example to 100 for percentages. The conditions and the words which use it stay as they are.
  "Preferences" has the maximum for the new stories.

In the builder they are in "other entities", after the other variables. `turns` and `chance` can have words for ranges of values,
as the other variables: for example, with "morning" from 0 to 20 and "evening" from 21, `{turns:word}` shows the time of the day.

You cannot give these names to a variable. An older story which already has one keeps it, instead of the automatic one.

### Random numbers

`random(6)` is a random number from 1 to 6, and `random(10, 20)` one from 10 to 20, both ends included. You can use it:

- in a condition: choose "random number" in the list of the variables. The value of any condition can be random too
- as the value which a consequence adds to a variable, subtracts from it, or sets it to
- in a text, between braces: `The dice shows {random(6)}.`

Each use is a new number, also in the same command and in consequences with the same conditions. To show a number which you also
use elsewhere, save it in a variable with a consequence, and write the name of the variable in the text.

If more consequences must depend on the same number, use the automatic variable `chance`, from 1 to 60 by default. For example, for three
results with the same probability, use the conditions "at most 20", "at least 21" and "at most 40", and "at least 41".

### Score

The command `score` prints the variable `score`, the maximum if there is a variable `max_score`, and the turns: "Your score is 25
out of 100, in 12 turns.". Every story has these two variables, which cannot be renamed or deleted. You can change their initial
values, words and notes, and change `score` with the consequences. A maximum of 0 is not shown. If both are 0 and no
consequence changes `score`, the game answers that the story has no score.

An older story gets the command when you save one of them, or a consequence which changes it, unless it already uses the word
`score` for something else: the form of the variable says so.

## Conditions

A consequence can have conditions on the [variables](#variables), also the [automatic ones](#automatic-variables), and
on where the things and the characters are: "Add condition on a thing", or "on a character", makes it happen only if it is, or is
not, in a location. For a thing, the location can also be an inventory, such as `hero inventory`, or what is in a [container](#containers), such as
`chest contents`.

What is in a container is also where the container is: a coin in a bag which the hero carries is both in `bag contents` and in
`hero inventory`.

For a number you can also choose "every", or "except every". For example, with `turns` and "every 5" something happens in the turns 5, 10, 15
and so on. With a variable it is true also for 0.

The same conditions can check the **status** instead of the place: in "Check" choose "status is", or "status is not". For
example, `read map` can work only if the lamp is `lit`. "Add condition on a location" is only for the status of a location; for
where the hero is, use the variable `location`. What counts is the current status, wherever the thing, the character or the
location is.

"Add condition on the light" checks if it is dark or lit where the hero is, or if the location of what has the consequence needs a light:
see [Darkness](#darkness). The location of a thing is also where its container, or who carries it, is.

A status which inherits a consequence does not change its conditions: in the status `initial` of the lamp, the condition "lamp is
initial" is false when the lamp is `lit`.

A thing, a character, a location or a status cannot be deleted while a condition needs it.

If the conditions of a consequence are false, the game prints its "Otherwise, answer", also when other consequences of the same
action happen: those texts come first. It prints nothing if the target of the consequence is in another status, for example when
the sword is already `sold`.

If the conditions stop all that an action can do, the action fails: the game prints only those texts or, if there are none, "You
can't do that.". Nothing changes, so a sword which cannot be paid is not taken by `take sword` either. Only `examine` always
describes the thing, and then adds those texts.

The conditions are checked before any consequence of the action happens: they do not see the money which the action spends,
and for `take lamp` the lamp is still where it was.

## Time

A consequence can also happen without a command. In the "Consequences" of a status, choose one of these as the action:

- "a turn passes": it happens after each turn, if its [conditions](#conditions) are true.
- "as soon as": it happens once, after the turn in which its conditions become true, and again only if they were false in the
  meantime.

A **turn** is an action which succeeded, and `wait` is one which does nothing else. An action which fails, a question of the game and
commands such as `look` and `inventory` take no turn, and `take all` takes only one.

For example, for a lamp with a battery create the variable `battery`. In the status `lit` of the lamp, when a turn passes, subtract 1
from it. Then, in the same status, as soon as `battery` is at most 0, change the status to `off`, with the text "The lamp goes
out.". In the same way, give the hero a finale as soon as `health` is at most 0.

The condition **turns in this status**, in the list of the variables, is only for what happens without a command. It is 0 in the turn in
which the current status begins, or at the start of the story: a bomb can explode when a turn passes, and only if the turns in its status
`lit` are 3.

- What happens to a **thing** or to a **character** happens wherever it is, also if it is not visible. For a **location**, only
  while the hero is there, and from the turn in which the hero enters. For what concerns the whole story, use the hero.
- The player reads the text only if they can see that thing or character, or what it changes: nobody reads that a lamp goes out in
  another room, or in a closed chest. Transitions and finales are always shown.
- "A turn passes" starts from the turn after the one in which the status begins: a lamp does not burn in the turn in which it is lit.
  "As soon as" can happen at once: a lamp without battery goes out in the turn in which it is lit.
- "As soon as" comes after all that happens when a turn passes, and can make the conditions of another one true. Each one happens
  once at most in a turn, and a finale stops the others.
- "As soon as" needs at least one condition, and none which is random, also with `chance`. Nothing happens if the conditions are already true
  when the story starts. For a location, it happens each time the hero enters while they are true.
- The statuses [inherit](#what-a-status-inherits) it, as the other actions. A status with something of its own when a turn passes has only
  that, and the same for "as soon as": if the hero dies as soon as `health` is 0, another status with its own "as soon as" needs this too.
  "Override" copies what it would inherit, and "Negate" removes it.
- The texts come after the answer to the command and the description of a new location. If they change the location, it is described again. There is no "Otherwise, answer", because there is no question.

### Characters who move

A character follows a route with a consequence for each step. For a guard who goes back and forth between the hall and the kitchen,
write these in its status:

- when a turn passes, only if `guard` is in `hall`, this moves to `kitchen`
- when a turn passes, only if `guard` is in `kitchen`, this moves to `hall`

The guard makes one step at each turn, because the conditions are checked before anything changes. To stop longer in a place, add a condition,
for example on [`chance`](#automatic-variables) or on a variable.

If the guard is visible and the hero is there, the player reads "A guard arrives.", with the
[name in location descriptions](#characters-without-a-name), and "The guard leaves.", with the name in replies. "Text when it leaves" and "Text when it arrives" replace them. Nobody reads what
happens elsewhere. This is only for what happens without a command: if a verb moves a character, write its feedback.

Instead of a location, "Moves to" can also be one of these:

- "Wanders through the exits": the character goes through an exit chosen by chance.
- "Follows the main character": the character makes one step on the shortest way to the hero. If they are together, it arrives just after
  the hero.

To make a character slower, add a condition on `turns`: with "every 2" it moves every other turn.

With "Only in these locations" it never enters the others, so it follows the hero only if there is a way through these. It uses the exits of the
current status of each location, but not those which require a verb other than `go`. If there is no way it stays where it is, without any
text, and the rest of the consequence happens anyway. The hero cannot wander or follow.

## Possibilities

A **possibility** of a status forbids or allows a verb, whatever its names are, and can explain why: "Do you think you have
wings??". The ones which apply are those of the current location, of the things in the inventory of the main character, and
of the main character, in their current statuses and also [inherited](#what-a-status-inherits).

- If only some of them allow the verb, the location comes before the things, and the things before the character. Mark a
  possibility as "Important" to make it win over the others.
- If more than one forbids it, the player reads the reason closest to the character: "you cannot fly", not "the ceiling is
  low".
- A verb without names needs a possibility which allows it, or a [consequence](#actions-and-consequences). A verb with names
  always needs a consequence, except the built-in `examine`, `take` and `drop`, and `put` with a container.
- A possibility which forbids a verb also stops its consequences.

## Characters without a name

The player can meet a character before knowing its name. In each status, "Name in location descriptions" is how the
character is introduced, and "Name in replies" is how the game calls it. If one is empty, the one of the `initial` status is
used, or else the name of the character.

For a character `john`, with `guard` as a synonym:

| Status    | In location descriptions | In replies | The player reads                               |
| --------- | ------------------------ | ---------- | ---------------------------------------------- |
| `initial` | A guard                  | the guard  | "A guard is here.", "You examine the guard."   |
| `known`   | John the guard           | John       | "John the guard is here.", "You examine John." |

The main character is "yourself" in the replies, unless it has a "Name in replies".

Until the name in the replies contains `john`, or a text of the story mentions it, the game does not understand
`examine john`, but only the synonyms such as `guard`.

## Names which the player does not know yet

The game does not understand the name of a thing, a character or a location which the player has not discovered, so the
replies do not reveal that it exists: `open trapdoor` gives "I don't know what you're talking about.", whether the story has
a trapdoor or not. A name is known, with its synonyms, when one of these is true:

- The thing or the character is visible where the main character is, or was before. A thing in the inventory counts too,
  and what is in a container only if its contents are not hidden.
- The main character has been in the location.
- One of its words was in a text which the player has read, such as a description, a transition or a reply. If a letter is
  about a "crimson gem", add `crimson gem` as a synonym of `ruby`: otherwise `take ruby` and `take crimson gem` are not
  understood until the ruby is visible.

## Versions of a story

In the story card:

- **Version** is for you and the players.
- **Artifact id** and **Save file version** identify the saved games. Increase the save file version when older saved games
  do not work any more, for example after renaming locations, things, characters or statuses. The game then refuses them.

## Japanese stories

Choose Japanese as the "Language" of the story to play it with Japanese commands and messages. A story with Japanese texts
and English commands does not need it. [test_ja.zip](resources/brew/stories/test_ja.zip) is a complete example, and
[JAPANESE.md](JAPANESE.md) lists the commands of the player.

- The player can type without spaces: `鍵を取る`, `北へ行く`, `扉を鍵で解錠する`. The particle is required. With two names, the
  one marked by `を` is the complement, wherever it is.
- Verbs are not conjugated automatically: add the forms you want to accept as synonyms. For `解錠する`, add `解錠して` and
  `解錠`.

## Debugging a story

"Story" > "Debug" opens a window with a script, which can be empty. "Start debugging" opens the game in another tab, connected to
the builder. After each command the builder shows the state of the game instead of what you wrote. It starts from the map:
open a form or the folders too, to see the current statuses, where everything is, and what the characters remember. The story
cannot be changed in the meantime. "LIVE" is visible as long as the two tabs are connected.

The game does not wait for ENTER in the introduction and in the transitions, and draws the pictures at once. It waits only at
the end of a finale, because it then closes: "Restart" works there too.

A **game script** saves you from typing the same commands each time. It is a text file with a command for each line. Empty
lines, and what follows a `#`, are ignored:

```
# exiting home
open door # let's see
e
take key
```

For a longer example, load `test.zip` and choose "Open..." in the window of the script: the file is
[test.script](resources/brew/stories/test.script).

The script is at the bottom of the builder, with its file and the controls, which are also in the game:

- "Run all" runs the commands from the highlighted line, and becomes "Pause". It stops at a command which fails, and at the
  breakpoints: click next to the number of a line to add one.
- Write a `@` before a command which must fail, such as `@take moon`: "Run all" does not stop there. It is marked in
  red when it fails, as the others, and the whole line is green if it succeeds instead.
- "Next command" runs only one.
- Alt+Enter (Option+Enter on a Mac), while you write in the script, runs the command under the cursor and goes to the next
  line, adding it at the end of the script. If that command is not the highlighted one, the script goes on from there: the
  lines in between are skipped, or run again if you went back.
- "Restart" starts the game again, and goes back to the first command.
- "Exit" ends the session, as closing the game does: the builder shows your story again, and the game goes on as a normal one.
  If the script has unsaved changes, the builder asks whether to save them.

The [variables](#variables) are next to the script, with their current values. A value which is not the initial one is yellow.
The [automatic](#automatic-variables) ones are at the end.

"Open game" and "Open builder", next to the controls, switch between the two tabs.

The builder writes next to a command what it did, instead of the comment which the line has, if any:

- A line with more commands, such as `take key. e`, has only one result: it fails if one of them fails.
- `feedback:` is the text which you wrote for that action. If there is none, only a command which fails has the answer of the
  game, such as "You can't do that.". It is removed when the command does not have it any more.
- `transition:` and `finale:` are the names of the text groups which are shown.

A long feedback is truncated, so that the line ends at column 200.

```
take cans of paint # feedback: You feel encumbered. # transition: that cans of paint can be heavy
```

The commands which you type in the game are added to the script, before the highlighted line, or at the end if it was all run.
Those which fail are left out, with `save`, `transcript`, `load` and `quit`. A typed `restart` is the same as "Restart". You can also edit
the script during the session. The builder remembers the last script of each story, but only "Save" and "Save as..." write it in
its file. A `restart` or a `quit` in a script needs no confirmation.

## Reserved words

The words shared by all the stories, such as the commands and the directions, are in
[resources/brew/reserved.json](resources/brew/reserved.json). To change them you need a copy of the source code: choose
"Builder" > "Reserved words", and save over that file. Each new story gets its own copy of these words, so the
stories already saved do not change.

## Publishing a story

To let others play your story, give them its `.zip` file, or publish a web page which starts it by itself, without the
builder. For the page you need a copy of the source code: see [Publishing a game](#publishing-a-game).

# For engineers

## Getting started

You need [Node.js](https://nodejs.org) 24.

```bash
npm install
npm run build    # the bundles are not in git
npx vite preview --outDir . --host localhost --port 5500 --strictPort
```

Then open <http://localhost:5500> for the game, and <http://localhost:5500/builder.html> for the builder. Any other static
server works, for example Live Server in VS Code.

## Commands

| Command                   | What it does                                                                       |
| ------------------------- | ---------------------------------------------------------------------------------- |
| `npm run watch`           | Builds each bundle again when its sources change                                   |
| `npm run build`           | Builds all the bundles. `build-main`, `build-svg`, `build-game` and `build-builder` build one |
| `npm run package-game`    | Packages the game, in a folder and a zip: see [Publishing](#publishing-a-game)     |
| `npm run package-all`     | Packages the [game and the builder](#publishing-the-builder-too) in the same way   |
| `npm test`                | Tests the engine, with the test runner of Node                                     |
| `npm run test:web`        | Tests the pages in Chromium, with Playwright. Build the bundles first              |
| `npm run test:web:ui`     | Opens the interactive mode of Playwright                                           |
| `npm run test:web:report` | Opens the last report of the tests of the pages                                    |
| `npm run coverage`        | Runs all the tests, and fails if they cover too little of the code                 |

Before the first test of the pages, install the browser with `npx playwright install chromium`. GitHub runs the build and
the coverage only when the workflow is started by hand: run the tests before pushing.

## Publishing a game

You can publish the game without the builder, as a folder of static files. There are two kinds of package:

| Command                                | What the player finds                                                     |
| -------------------------------------- | ------------------------------------------------------------------------- |
| `npm run package-game`                 | A button which loads a story from a `.zip` file                           |
| `npm run package-game -- my-story.zip` | Your story, which starts by itself. At the end, a button to play it again |

The second kind can also be created without the source code: in the builder choose "Story" > "Download web bundle". It downloads
`my-story-bundle.zip`, named after the file of the story, with the open story as it is, including the changes which are not
saved yet. Extract it, and upload its files as in step 5.

To use the commands:

1. Get the source code and [Node.js](https://nodejs.org) 24, and run `npm install` once in its folder. `npm run build` is
   not needed: the package has its own bundles.
2. To publish a story, save it from the builder with "Story" > "Save as...".
3. Create the package, with the path of the story if there is one. The path is absolute, or relative to the root of the
   repository. Do not forget the `--` before it, and use quotes if it contains spaces:

   ```bash
   npm run package-game -- "/path/to/my story.zip"
   ```

   The package is in `dist/game/`, and `dist/game.zip` contains the same folder. They replace the previous ones. If the file is
   not a valid story, the command says why and the previous package stays as it was.

4. Try it on <http://localhost:5501>:

   ```bash
   npx vite preview --outDir dist/game --host localhost --port 5501 --strictPort
   ```

5. Upload everything which is inside `dist/game/`, keeping its folders, to any static host. It can be the root of a site or a
   subfolder, such as `https://example.com/my-game/`.

To publish a new version of the story or of the game, create the package and upload it again. If the saved games of the
players do not work with the new story, first increase its [save file version](#versions-of-a-story).

- The game does not start if you open `index.html` as a file: it needs a web server, as in step 4.
- The package of a story has only what the story needs: the pixel fonts and the renderer of the SVG images are left out if its
  [style](#the-style-of-the-game) does not use them.
- The story is in the package as `story.zip`: anyone who plays it can also download it, and open it in the builder.

### Publishing the builder too

```bash
npm run package-all
```

This creates `dist/all/`, and `dist/all.zip` which contains that folder, with the whole software: the game is
`index.html`, which has the button that opens the builder, and the builder is `builder.html`. It contains no stories:
they are loaded from files, or created in the builder. Try it and upload it as in steps 4 and 5, with `dist/all` instead
of `dist/game`. It needs a web server too.

## Architecture

| Bundle              | Source               | What it is                                          |
| ------------------- | -------------------- | --------------------------------------------------- |
| `main-bundle.js`    | `aftertaste/main.js` | The engine, which runs in a Web Worker              |
| `svg-bundle.js`     | `aftertaste/svg-renderer.js` | The renderer of the SVG images, which the engine loads when it draws the first one |
| `game-bundle.js`    | `web/game/app.js`    | The page of the game                                |
| `builder-bundle.js` | `web/builder/app.js` | The page of the builder, with its Svelte components |

The engine has no access to the page. The two exchange messages on named channels, listed in `web/main/main-worker.js`.

```
aftertaste/            the engine (CommonJS)
  adb/                 the in-memory database of the entities
  brew/engine/         entities, parser, execution of the commands, saved games
  brew/ui/             the terminal, and the drawing of the images
  core/                messages with the page, translations
web/                   the pages (ES modules)
  main/                starts the worker, and lists the calls in both directions
  common/              shared by the two pages
  vendor/              jQuery, Bootstrap and its icons, as they are released
  game/  builder/      one folder for each page
resources/brew/        reserved words and example stories
scripts/               build, package of the game and coverage
tests/                 tests of the engine, and of the pages in tests/web/
```

[CLAUDE.md](CLAUDE.md) has the details: how the parts work together, and the rules to follow when changing them. It is
written for coding agents, but it is just as useful to people. Known problems go in [BACKLOG.md](BACKLOG.md), and the plans
of the larger changes in [docs/plans](docs/plans/).

## File formats

- **Story** (`.zip`): one root folder which contains `adb.type`, `story.json` with all the entities, and `images/` with one
  file for each location status that has an image, named `<location>-<status>` with the extension of its type. Write it with the builder, not by
  hand. The optional `folderExpansion` of `story.json` says which folders are expanded in the builder, by path: those which
  are missing are expanded. The optional `locationPositions` says where the locations are on the map, by id: the builder
  places those which are missing. The optional `statusLine` has the texts of the status line: `left`, `center` and `right`. The optional `style` has
  what is different from the default: `font`, `theme`, or `ownTheme` with the `name` and all the `colors` of a theme of the author, and `images`,
  which is `original` if they are not drawn with pixels.
- **Saved game** (`.save`): a JSON file with only what changed since the beginning of the story, the statistics
  and the names which the player knows.

## Making a release

Versions follow [Semantic Versioning](https://semver.org). Describe each change that players, authors or engineers can
notice under "Unreleased" in the [changelog](CHANGELOG.md). To release, commit everything and run:

```bash
npm version 1.4.3        # or: npm version patch, minor or major
git push --follow-tags
```

`npm version` runs the engine and the web tests, sets the version in `package.json`, which the game and the builder show, moves what is
under "Unreleased" in the changelog to the new version, commits and adds the tag. For a candidate, such as
`npm version 1.5.0-rc.1`, the changelog does not change. At the end it creates the [package](#publishing-the-builder-too) of the new
version in `dist/all` and `dist/all.zip`. If only this last step fails, the release is already complete: run `npm run package-all` again.

Do not create the tag with `git tag`: the version in `package.json` would not change.

# License

Aftertaste is distributed under the GNU General Public License, version 3: see [LICENSE](LICENSE).

The stories created with Aftertaste are not covered by it: their authors choose the license, also when a story is published
together with the game. This includes the reserved words which the builder copies into each story. The game itself remains under
the GPL: keep the `LICENSE` file which is in its packages.

The fonts in [web/game/css/fonts](web/game/css/fonts/) are under the SIL Open Font License, and the libraries in
[web/vendor](web/vendor/) under their own licenses: the texts are next to them.
