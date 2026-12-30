# Backlog

Known problems and improvements which are not scheduled yet. Longer entries have a plan in `docs/plans/`.

- **Variables in the inventory.** A variable can have an optional text, such as `{money} gold coins`, which `inventory` lists after
  the things, and the option to hide it when the value is 0. It is only a text: `drop coins` does not work, and the form says so.
- **Containers.** A thing can contain others, also other containers, but never itself. Its contents are in a hidden location of
  its own (`Thing.ContentsId`), like the inventory of a character: it is not in the map or in the lists, and follows the renaming
  and the deletion of the thing. To do before the variables which can be taken, whose amounts can then be in a container too.
  - Each status says if the contents are hidden, visible but not reachable (a glass case) or reachable, and inherits it from
    `initial`. The author opens and closes a container with the consequences, as now.
  - A surface, such as a table, is a container with `on` instead of `in`.
  - The visible contents have their own line in the description of the location, "The chest contains: a lamp.", also after `open`
    and `examine`, and in `inventory` for a container which is carried.
  - `take lamp` also takes from a reachable container, and `take lamp from chest` is a new sentence. `put lamp in chest` is
    built-in: it moves the lamp, and then the consequences happen. If the second thing is not a container, only the consequences
    count. Both also in Japanese. The existing stories need a way to get the word `put`.
  - `drop lamp` with the lamp in a carried bag says to take it out first. `take all` ignores the contents.
  - A container which is not empty cannot be deleted in the builder: the error says what is inside.
  - No limits on the contents, neither numbers nor a choice of the things: for a scabbard or a lock, normal things with
    consequences are enough.
- **Condition on where a thing is.** For example "the lamp is in the chest", also for locations and inventories: a new type in
  `rule-types.js`, to do soon after the containers.
- **Variables which can be taken and dropped (TO BE DISCUSSED FURTHER).** After the variables in the inventory: `take coins`,
  `drop 5 coins`, also with `all`. The value is what the hero carries, and the variable has a separate amount for each location,
  shown in its description; the inventories of the other characters are locations too. The variable needs a name which the player
  can type, with synonyms, and a text for the amount 1. A consequence can change the amount in a location; a condition which
  reads it can come later. With the containers, `put 5 coins in chest` moves them. Accepted limits: `take` and `drop` have
  no consequences, and `give coins to` does not work. The alternative is a thing with a quantity, a much bigger change.
- **Message when a variable changes.** An option of the variable: the game prints, for example, "Your score has gone up by 5
  points.", and the author does not write it in each consequence.
- **Words instead of the numbers of a variable.** Ranges of values with a text, such as 0-20 "dying" and 21-60 "wounded", to be
  shown in any text of the story and in the status line.
- **Automatic variables.** `location` (where the hero is) and `turns` are read-only, and can be used in conditions and texts; a
  condition on `location` chooses it from a list. `score` and `max_score` are normal variables with a reserved name, which the new
  `score` command prints. An older story which already has a variable with one of these names keeps it.
- **Random numbers.** `random(min, max)`, and `random(n)` for 1 to n, both ends included, wherever a variable or its value can be
  used: conditions, changes and texts. Each use is a new roll, also in the same command: to show a number, save it in a variable.
  A random number in the description of a location must not make the game print it again when nothing else has changed.
- **Automatic variable `chance`.** A read-only number from 1 to 60, rolled once for each command, so that more consequences can
  depend on the same roll: `chance <= 20` happens one time out of three. It is 60 because it can be divided exactly in 2, 3, 4, 5
  and 6 parts. Part of the random numbers, and with a reserved name as the other automatic variables.
- **Time.** The game counts the turns, and something can happen after some of them, without a command: a lamp which goes out,
  or characters which move by themselves. Also what happens as soon as a variable has a value, such as a finale when the health is
  0. Use the conditions of `rule-types.js`. To decide: which commands take a turn.
- **Game: `transcript` command.** Saves in a text file all that was typed and printed, for example to know what the testers of a
  story tried to do.
