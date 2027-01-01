# Backlog

Known problems and improvements which are not scheduled yet. Longer entries have a plan in `docs/plans/`.

- **Message when a variable changes.** An option of the variable: the game prints, for example, "Your score has gone up by 5
  points.", and the author does not write it in each consequence.
- **Time.** The game counts the turns, and something can happen after some of them, without a command: a lamp which goes out,
  or characters which move by themselves. Also what happens as soon as a variable has a value, such as a finale when the health is
  0. Use the conditions of `rule-types.js`. To decide: which commands take a turn.
- **Game: `transcript` command.** Saves in a text file all that was typed and printed, for example to know what the testers of a
  story tried to do.
