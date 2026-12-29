/**
 * The files of the open story: { json, zip, rootFolder }
 *
 * - `json`: its StorySaveInfo as text. The game changes the entities it loads, so a restart needs another copy
 * - `zip`: its zip as an ArrayBuffer, which has the images
 * - `rootFolder`: the name of the only folder in the root of the zip
 */
let files = null;

module.exports = {
  get() {
    if (!files) throw new Error("No story loaded");
    return files;
  },
  /** Replaces all the files at once */
  set(newFiles) {
    files = Object.freeze({ ...newFiles });
  },
  clear() {
    files = null;
  },
};
