/** Tells whether the open story has changes which are not in a .zip file yet: they are only in memory */
class UnsavedChanges {
  // counts the changes. Two numbers, because the story can change again while its file is being saved
  #current = $state(0);
  #saved = $state(0);

  get exist() {
    return this.#current !== this.#saved;
  }

  /** The version of the story, for markSaved */
  get version() {
    return this.#current;
  }

  add() {
    this.#current++;
  }

  /** To be called when a file with this version of the story has been saved */
  markSaved(version) {
    this.#saved = version;
  }

  /** To be called when another story is open */
  reset() {
    this.#saved = this.#current;
  }
}

export const unsavedChanges = new UnsavedChanges();
