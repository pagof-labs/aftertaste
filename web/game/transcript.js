// All that was typed and printed since a story was opened. It is only in memory, until the player saves it
import { version as aftertasteVersion } from "../../package.json";
import { saveToFile } from "../common/file-save.js";

export class Transcript {
  #header = [];
  #lines = [];
  #fileName = "";

  /** To be called when a story is opened, and not when it starts again: a restart goes on with the same transcript */
  start({ title, version, author, artifactId }) {
    this.#header = [
      `${title} ${version ?? ""}`.trim(),
      author,
      `Aftertaste ${aftertasteVersion}`,
      new Date().toLocaleString(),
      "",
    ];
    this.#lines = [];
    this.#fileName = `${artifactId}-transcript.txt`;
  }

  /** As in the terminal: also what the game prints only for a while, such as "(Press ENTER to continue)" */
  print(text) {
    this.#lines.push(text);
  }

  /** Removes the last texts, as the terminal does */
  pull(count) {
    this.#lines.splice(Math.max(0, this.#lines.length - count), count);
  }

  get isEmpty() {
    return this.#lines.length === 0;
  }

  toString() {
    const text = [...this.#header, ...this.#lines]
      .join("\n")
      .replaceAll("\u00a0", " ")
      .replace(/[ \t]+$/gm, "")
      .replace(/\n{3,}/g, "\n\n"); // the terminal has more empty lines than a file needs
    return `${text.trimEnd()}\n`;
  }

  /** Rejects with an AbortError if the player closes the file picker */
  async save() {
    await saveToFile(this.#fileName, ".txt", this.toString());
  }
}
