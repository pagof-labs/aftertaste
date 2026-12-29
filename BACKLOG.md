# Backlog

Known problems and improvements which are not scheduled yet. Longer entries have a plan in `docs/plans/`.

- **Game: status line.** The author chooses some variables which the player always sees above the terminal, each one with a label,
  as the score in Zork.
- **Time.** The game counts the turns, and something can happen after some of them, without a command: a lamp which goes out,
  or characters which move by themselves. Also what happens as soon as a variable has a value, such as a finale when the health is
  0. Use the conditions of `rule-types.js`. To decide: which commands take a turn.
- **Game: `transcript` command.** Saves in a text file all that was typed and printed, for example to know what the testers of a
  story tried to do.
