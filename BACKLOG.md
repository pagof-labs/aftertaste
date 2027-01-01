# Backlog

Known problems and improvements which are not scheduled yet. Longer entries have a plan in `docs/plans/`.

- **Time.** The game counts the turns, and something can happen after some of them, without a command: a lamp which goes out,
  or characters which move by themselves. Also what happens as soon as a variable has a value, such as a finale when the health is
  0. Use the conditions of `rule-types.js`. `wait`, "a turn passes" and "as soon as" are done, and
  the movement of the characters is in [the plan](docs/plans/time.md).
- **Chance.** Add a preference to change the range of `chance` from the default value of 60.
- **Getting lost.** (Zork) Areas (locations) where the movement is only approximately what the user requires, like forests, deserts, labyrints, sewage systems... Like going West from A, then East, seldom returns you to A.
- **Game: `transcript` command.** Saves in a text file all that was typed and printed, for example to know what the testers of a
  story tried to do.
