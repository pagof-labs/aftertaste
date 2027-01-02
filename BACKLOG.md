# Backlog

Known problems and improvements which are not scheduled yet. Longer entries have a plan in `docs/plans/`.

- **Getting lost.** (Zork) Areas (locations) where the movement is only approximately what the user requires, like forests, deserts, labyrints, sewage systems... Like going West from A, then East, seldom returns you to A.
- **Style settings and raster images.** Let the user configure default font in preferences and in the story (initially: only basic fonts like serif, sans, Georgia, ... with no installation). Unload pixelated aftertaste fonts in the bundle if not needed. Allow using raster images without the SVG render. (Optional: Unload SVG renderer in the bundle if not needed. ) 
- **Builder.** Export all story data (excluding images) to a .md file.
- **Parser: `look at` and `look in`.** `look at chest` answers "I don't know what you're talking about." and `look in chest` "I can't
  understand.", also if the chest is there. Both should be the same as `examine chest`.
- **Dialogues.** The player asks a character about a topic, as in `ask imp about hammer`, or `talk to imp`. Today the author can only use
  verbs with the names of things and characters. To decide: whether a topic can be something which is not an entity.
- **Checks in the game scripts.** `@` only checks that a command fails. A line could check the state of the game after a command, for
  example that `chest` is `open`, `key` is in the inventory or `score` is 10: "Run all" stops there if it is not true. To decide: the
  syntax, and if a line can also check the text which the player reads.
- **Game: optional map for the player.** There is none by choice: drawing it is part of the genre. The author could enable it in a story,
  off by default. It must show only the locations where the player has been, and not reveal hidden exits. To decide: how it treats the
  dark places and those where the player gets lost.
- **Game: optional compass for the player.** A small compass with the exits of the current location, as some adventures had. The author
  could enable it in a story, off by default, separately from the map. It must not reveal hidden exits. To decide: if a click on a
  direction goes there, what it shows in the dark, and if it shows the exits which need a verb other than `go`.

# Out of scope
- **Game: `undo` command.** The player goes back to before the last turn. To decide: how many turns, and if it is possible after a
  finale, where it is needed most but the story closes. [OUT OF SCOPE : the user can save and restore the game] 
