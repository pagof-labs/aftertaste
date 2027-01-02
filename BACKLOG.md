# Backlog

Known problems and improvements which are not scheduled yet. Longer entries have a plan in `docs/plans/`.

- **Game.** [TO BE DISCUSSED] Add "Uncountable" attribute to things, for better wording in automatic descriptions: "water" => "a water" currently, "some water" would be very nice. 
- **Game: `transcript` command.** Saves in a text file all that was typed and printed, for example to know what the testers of a
  story tried to do.
- **Game: "an" before a vowel.** `inventory` says "You currently own: a amulet.", because the article is always "a". See also
  "Things" above: both are about the article. To decide: how the author corrects the exceptions, such as "an hour".
- **Game: `help` command.** Explains briefly how to play, with the main commands. Now the game does not know the word.
- **Game: `x me`.** `me` and `myself` should be the main character. Now the game answers that it does not know what they are.
- **Game: more things or commands in one line.** `take key and lamp`, and `take lamp. look` or `take lamp then look`, as in Zork.
  To decide: what happens to the rest of the line after a failure, a question or a transition.
- **Game: `all` with the containers.** `put all in chest` and `take all from chest`, which now are not understood.
- **Darkness.** (Zork) Locations where the player sees nothing without a light. To decide: whether the
  conditions on the status are enough, or the locations and the things need attributes of their own.
- **Getting lost.** (Zork) Areas (locations) where the movement is only approximately what the user requires, like forests, deserts, labyrints, sewage systems... Like going West from A, then East, seldom returns you to A.
- **Style settings and raster images.** Let the user configure default font in preferences and in the story (initially: only basic fonts like serif, sans, Georgia, ... with no installation). Unload pixelated aftertaste fonts in the bundle if not needed. Allow using raster images without the SVG render. (Optional: Unload SVG renderer in the bundle if not needed. ) 

# Out of scope
- **Game: `undo` command.** The player goes back to before the last turn. To decide: how many turns, and if it is possible after a
  finale, where it is needed most but the story closes. [OUT OF SCOPE : the user can save and restore the game] 
