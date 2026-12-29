/**
 * The commands which were typed, also by the script while debugging, to show them again with the arrows. They are lost when
 * the page is closed
 */
export class CommandHistory {
  #commands = [];
  #position = 0; // of the command which is shown. After the last one there is what the player is typing
  #draft = "";

  /** Adds a command, and goes back to the end. The same command twice in a row is only one */
  add(command) {
    if (command !== this.#commands.at(-1)) this.#commands.push(command);
    this.#position = this.#commands.length;
    this.#draft = "";
  }

  clear() {
    this.#commands = [];
    this.#position = 0;
    this.#draft = "";
  }

  /**
   * @param {number} step - -1 for the previous command, 1 for the next one
   * @param {string} current - What is in the prompt, which comes back after the last command
   * @returns {string|null} The text to show, or null if there is nothing else in that direction
   */
  move(step, current) {
    const position = this.#position + step;
    if (position < 0 || position > this.#commands.length) return null;
    if (this.#position === this.#commands.length) this.#draft = current;
    this.#position = position;
    return this.#commands[position] ?? this.#draft;
  }
}
