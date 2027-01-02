/** What the game remembers of the previous commands, in order to understand the next one. It is not in the saved games */
class Conversation {
  // the last thing, character or location which a command was about, for "it": { name, entity }
  referent;
  // the executor of the last command which was understood, for "again"
  lastExecutor;
  // what the game has just asked, because a name can mean more than one thing: see askWhichOne in names.js.
  // Or, in Japanese, because a verb has no object: see AskObjectExecutor
  // Its `rest` has the commands of the same line which wait for the answer: see terminal.js
  question;
  // whether the last input was the answer to the question
  isAnswer;

  constructor() {
    this.clear();
  }

  /** To be called when a game starts, or starts again: the entities are not the same any more */
  clear() {
    this.referent = null;
    this.lastExecutor = null;
    this.question = null;
    this.isAnswer = false;
  }
}

module.exports = new Conversation();
