# Changelog

The notable changes of Aftertaste. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
versions follow [Semantic Versioning](https://semver.org). The versions before 2.2.0, the first one in the public repository,
are summarized.

## [Unreleased]

## [2.12.0] - 2027-01-02

### Added

- Builder: "Style of the game" in the panel of the story: its font and its color theme, with a preview.
- Builder: preferences for the font and the color theme of the new stories.
- Builder: "Manage themes", in the story and in the preferences, to create, change, export and import your color themes.
- Builder: a story can have PNG, JPG, GIF, WebP and BMP images, or SVG shown with their fills and colors.

### Changed

- The packages of a game with its story have only what it needs: its font, and the drawing of SVG with pixels.
- Game: the start page loads faster, because its picture is much smaller (89 KB instead of 1.5 MB).

## [2.11.1] - 2027-01-02

### Added

- Builder: a condition on whether the location of a thing or character needs a light, e.g. for guards with torches.
- Builder: conditions "every" and "except every" on the numbers, e.g. for what happens every 2 turns.

### Changed

- Builder: the panels, such as the forms, no longer cover the top bar and the title of the story.

### Fixed

- Game: who arrives in the dark and turns on a light in the same turn is announced, before the description.

## [2.11.0] - 2027-01-02

### Added

- Game: in a dark place the player sees nothing without a light, such as a lamp or a glowing character.
- Builder: "Add condition on the light", for what happens only if it is dark, or only if the player can see.
- Builder: "Light" and "Description in the dark" for a location status, "Gives light" for things and characters.

## [2.10.0] - 2027-01-02

### Added

- Builder: a thing can have its own article or quantifier, such as "some water", or none.
- Game: `me` and `myself` are the main character: `examine me` shows its description.
- Game: `help`, or `?`, explains how to play.
- Game: `take all from chest` and `put all in chest`.
- Game: a command can have more names, as `take key and lamp` or `put key, lamp in chest`.
- Game: a line can have more commands, as `take key. look` or `take key and go north`.
- Game: `transcript`, or "Save transcript" after the end, saves all that was typed and printed.
- Builder: on the map, the list of the things of a location includes those in its containers and inventories.
- Builder: the lists of things, also in the forms, include the amounts which can be taken, such as coins.
- Builder: "Download web bundle", "Play" and "Debug" are also next to "Edit", in the header of the story.

### Changed

- Builder: a new logo, and the menu "Aftertaste builder" is now called "Builder".
- Game: the start page has the new logo.

### Fixed

- Game: the lists say "an amulet" instead of "a amulet".
- On macOS, a file which was just saved is no longer sometimes disabled when choosing a file to open.

## [2.9.0] - 2027-01-02

### Added

- `wait`, or `z`, lets a turn pass. It can have consequences, as the other verbs.
- A consequence can happen each time a turn passes, without a command: for example, a lamp which consumes its battery.
- A consequence can happen as soon as its conditions are true: for example, a finale when the health is 0.
- What happens without a command can depend on the turns passed in the current status, for example for a bomb.
- A consequence can have a condition on where a character is: for example, to make a guard follow a route.
- A consequence can have a condition on the status of a thing, a character or a location.
- The second name of an action, such as the key in `unlock door with key`, can be in any status.
- A character can wander through the exits, or follow the main character, also only in some locations.
- The maximum of the automatic variable `chance`, 60, can be changed in its form, and in "Preferences" for new stories.
- Game: the player reads when a character who moves without a command leaves or arrives.

### Changed

- Builder: in the list of the consequences, the conditions begin with an icon and "if", instead of "only if".
- Builder: the section "Actions" of a status is now called "Consequences".

### Fixed

- Builder: changing the language of a story no longer breaks a word of the author which is also a predefined synonym.

## [2.8.1] - 2027-01-01

## [2.8.0] - 2027-01-01

### Added

- Builder: a folder dropped on "other entities" or on the background is no longer inside another one.
- Builder: the automatic variables `location`, `turns` and `chance` are in the folders, with "other entities".
- A variable can have a text, such as `{money} gold coins`, which `inventory` lists after the things.
- The player can take, drop and put an amount of a variable, such as `drop 5 coins`.
- `give 5 coins to merchant` works if the character has a consequence for it. A container can have one for `put`.
- A consequence can have a condition on the amount received, and change the amount of a variable in a location.
- A variable can have texts which the game prints when it increases or decreases, such as `You lose {money:change} coins.`
- The automatic variables `turns` and `chance` can have words, such as `{turns:word}`.
- Builder: the searches also find what has consequences which change a variable, or have a condition on it.
- Builder: in the list of the consequences, a click on a variable or on another entity opens its form.

### Changed

- Every story has the variables `score` and `max_score`, which cannot be renamed or deleted. A maximum of 0 is not shown.
- Builder: the form of a variable has sections which open and close, as those of the statuses.
- Builder: the title of a closed section, in the forms of the statuses and of the variables, shows what is wrong in it.
- Builder: the borders of the buttons are brighter.
- Builder: "You have unsaved changes" is yellow, as the other warnings.
- Builder: a new possibility shows a hint above its buttons, instead of an error on the action.

## [2.7.0] - 2027-01-01

### Added

- Builder: "Add folder", in the menu of "other entities", adds a folder which is not inside another one.
- A variable can have words for ranges of values, which `{name:word}` shows in the texts and in the status line.

### Changed

- Builder: a synonym shared by more names is listed once, and its form shows and changes all its names.
- Builder: "This word is a synonym of" replaces "Canonical" in the form of a word, and can have more names.
- Builder: each preference has a note which explains it.
- Builder: the folders of a new story are no longer inside a folder called "story".
- Builder: while debugging, the builder notes are shown as read-only text in a box, and only if there are some.
- Builder: in the forms only the current status is open. The others slide open under the mouse, or with an open section.
- Builder: the compass of the exits is smaller, made of arrows, and in the title of the closed "Directions" section.
- Builder: "Edit" is next to the title of the story, and the warning about the unsaved changes is on the same line.
- Builder: the panel of the story has "Save" and "Save and continue", and warns about the unsaved changes.
- Builder: the outlined buttons have a light background of their own color, and a brighter text.

### Fixed

- Builder: while debugging, "Center on Main Character" goes where the character is in the game, not in the written story.

## [2.6.1] - 2026-12-31

### Added

- Conditions, changes of variables and texts can use random numbers, such as `random(6)` or `random(10, 20)`.
- Conditions and texts can use the automatic variable `chance`, a random number from 1 to 60, new for each command.

## [2.6.0] - 2026-12-31

### Added

- Builder: the names of the directions in the form of a location are buttons which open the connected location.
- Builder: a small compass with the same buttons is shown while the "Directions" section of a status is closed.

## [2.5.1] - 2026-12-31

### Added

- A direction can have a feedback, shown if there is no exit or the player does not use its verb.

### Changed

- Game: the reply to an unknown name is "I don't know what you're talking about.", and unknown verbs are quoted.
- Game: the picture disappears at the next command, until you `look`, enter a location or its description changes.
- Game: entering a location describes it also if its description is the same as the previous one.
- Builder: the badge "Inherited", "Overrides initial" or "Negated" of an exit is next to the name of its direction.

## [2.5.0] - 2026-12-30

### Added

- Builder: a consequence can have conditions on where a thing is: in a location, an inventory or a container.
- Builder: conditions and texts can use the automatic variables `location`, where the hero is, and `turns`.
- Game: the `score` command prints the variables `score` and `max_score`, and the turns.

### Changed

- The game and the builder have updated logos.

## [2.4.1] - 2026-12-30

### Changed

- Builder: the form of a new location, thing or character opens with the focus on its name.
- Builder: the things which are containers have their own icon.

### Fixed

- Builder: closing the form of a new thing or character without editing it no longer asks about unsaved changes.

## [2.4.0] - 2026-12-30

### Added

- The game can show a status line above the picture, with texts and variables chosen in the story panel.
- Things can contain other things, or have them on top: choose "Container" in the form of a thing.
- Each status of a container says if its contents are hidden, visible or reachable.
- Game: `put lamp in chest` and `take lamp from chest` are built-in, also in Japanese.

### Changed

- Game: in Japanese, 箱から取る asks what to take, instead of taking the box.
- Game: "Otherwise, answer" is printed whenever its conditions are false, even if other consequences of the action happen.
- Builder: the forms no longer repeat under the name what the player types.

### Fixed

- Builder: a thing or character added from the menu of a folder no longer starts in an inventory.

## [2.3.1] - 2026-12-30

### Added

- Game: the images can have clip paths (`clip-path`), for example to hide the lines which are behind something.

### Changed

- `npm run package-game` and `npm run package-all` also create a zip of the folder, next to it.
- `npm version` creates the package of the game and the builder at the end.

### Fixed

- Game: images with nested groups, group colors, rectangles, reused symbols (`<use>`), any transform or multi-part paths
  are drawn correctly.

## [2.3.0] - 2026-12-30

### Added

- Variables: story numbers, such as money or a score, shown in texts with `{money}` and kept in saved games.
- Builder: consequences can change a variable, and have conditions on variables with an answer for when they are false.
- Builder: consequences of an action with the same conditions are shown together; you can add others or edit their
  conditions.
- Builder: while you debug a story, the values of the variables are next to the script.

### Changed

- Builder: "Add Consequence" next to an action shows the action as text, instead of the fields already filled in.
- Game: a plain gray border replaces the picture of a monitor around the page.
- Builder: the logo has new colors.

## [2.2.2] - 2026-12-29

### Changed

- The game and the builder have new logos.

## [2.2.1] - 2026-12-29

### Added

- The licenses of the fonts are next to them, also in the packages of the game.

## [2.2.0] - 2026-12-29

### Added

- The game and the builder show their version, with a link to its source on GitHub.
- Builder: "Story" > "Download web bundle" downloads the game with the open story, ready to be published on a web site.
- Builder: the "About" panel has the changelog and the text of the license, which does not cover your stories.
- The packages of the game contain the `LICENSE` file.

### Changed

- Builder: the map is zoomed in more when it opens or goes to a location.

## 2.1.0 - 2026-12-29

### Added

- While you debug a story, a button switches between the game and the builder.
- Builder: Alt+Enter runs the command of the script under the cursor.

## 2.0.0 - 2026-12-29

### Added

- Builder: words, synonyms, text groups, things and characters can be created from the forms which use them.
- Builder: the target of a consequence can be in "Any status".

### Changed

- **Breaking:** the stories and the saved games of the previous versions cannot be opened any more.
- Names of locations, things and characters are exactly what the player types; one word can name one of each.
- Game: names are understood only after the player has seen them or read about them.

## 1.10.0 - 2026-12-28

### Added

- Builder: undo and redo, a search in the folders, and the selection of many locations on the map.

### Changed

- The game and the builder load nothing from other sites, so they also work without the network.

## 1.9.0 - 2026-12-28

### Added

- `npm run package-game` and `npm run package-all` create a folder to upload to any static host.
- The game asks which thing you mean, understands `it`, `again`, `take all` and `drop all`, and arrows recall commands.

### Changed

- `x` means `examine`, and no longer `quit`.

## 1.8.0 - 2026-12-27

### Added

- Builder: "Save" writes in the file the story was loaded from.
- Builder: the map has a search, and a button which shows the main character.

## 1.7.0 - 2026-12-27

### Added

- Builder: "Debug" shows the state of the game while you play, and runs scripts of commands with breakpoints.
- Builder: the map shows the characters and the things in their locations.
- Builder: folders can be renamed.

### Changed

- Builder: the map is the first view.

## 1.6.0 - 2026-12-25

### Added

- The statuses inherit from the `initial` one, and can override or negate what they inherit.
- The verbs used alone, such as `sleep`, can have consequences.
- Builder: exits can be added, edited and removed on the map.
- Builder: notes for the author, and links between the related entities in the forms.

## 1.5.0 - 2026-12-25

### Added

- Builder: a map of the locations, in layers, which can be dragged.
- Builder: a new location can be created from a direction of another one.

## 1.4.0 - 2026-12-24

### Added

- Builder: a panel for the reserved words, copies of the statuses, and warnings about the unsaved changes.
- Builder: entities and folders can be deleted.
- Characters can be called in a different way in each status.

### Changed

- The license is GPLv3, as in the `LICENSE` file, instead of ISC.

### Removed

- **Breaking:** stories in the YAML format are not supported any more.

### Security

- The texts of a story are shown as plain text, so a story cannot run scripts in the page.

## 1.3.0 - 2026-12-23

### Added

- The builder, a graphical editor for all the parts of a story.
- Stories in `.zip` files, also in Japanese, and saved games in files on the computer of the player.

## 1.2.0 - 2025-02-09

- First version for the browser: the engine and the game in the browser.

[Unreleased]: https://github.com/pagof-labs/aftertaste/compare/2.12.0...devel
[2.12.0]: https://github.com/pagof-labs/aftertaste/compare/2.11.1...2.12.0
[2.11.1]: https://github.com/pagof-labs/aftertaste/compare/2.11.0...2.11.1
[2.11.0]: https://github.com/pagof-labs/aftertaste/compare/2.10.0...2.11.0
[2.10.0]: https://github.com/pagof-labs/aftertaste/compare/2.9.0...2.10.0
[2.9.0]: https://github.com/pagof-labs/aftertaste/compare/2.8.1...2.9.0
[2.8.1]: https://github.com/pagof-labs/aftertaste/compare/2.8.0...2.8.1
[2.8.0]: https://github.com/pagof-labs/aftertaste/compare/2.7.0...2.8.0
[2.7.0]: https://github.com/pagof-labs/aftertaste/compare/2.6.1...2.7.0
[2.6.1]: https://github.com/pagof-labs/aftertaste/compare/2.6.0...2.6.1
[2.6.0]: https://github.com/pagof-labs/aftertaste/compare/2.5.1...2.6.0
[2.5.1]: https://github.com/pagof-labs/aftertaste/compare/2.5.0...2.5.1
[2.5.0]: https://github.com/pagof-labs/aftertaste/compare/2.4.1...2.5.0
[2.4.1]: https://github.com/pagof-labs/aftertaste/compare/2.4.0...2.4.1
[2.4.0]: https://github.com/pagof-labs/aftertaste/compare/2.3.1...2.4.0
[2.3.1]: https://github.com/pagof-labs/aftertaste/compare/2.3.0...2.3.1
[2.3.0]: https://github.com/pagof-labs/aftertaste/compare/2.2.2...2.3.0
[2.2.2]: https://github.com/pagof-labs/aftertaste/compare/2.2.1...2.2.2
[2.2.1]: https://github.com/pagof-labs/aftertaste/compare/2.2.0...2.2.1
[2.2.0]: https://github.com/pagof-labs/aftertaste/releases/tag/2.2.0
