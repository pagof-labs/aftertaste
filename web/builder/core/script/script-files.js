// The files of the scripts, and the last script of each story, which is remembered by the browser with its text
import { webLog, LogLevel } from "../../../../aftertaste/brew/engine/utils/log.js";
import { chooseFile, isAllowed, saveToFile, writeFile } from "../../../common/file-save.js";
import { createStore } from "../../../common/indexed-db.js";
import { isSameText, normalizeText } from "./game-script.js";

const EXTENSION = ".script";

const withStore = createStore("aftertaste-scripts", "last-scripts");

/**
 * @typedef {Object} Script
 * @property {string} name - Of its file. The user can change it, or it was never saved
 * @property {string|null} savedName - The name of its file, or null if it was never saved
 * @property {string} text - Normalized: see game-script.js
 * @property {string} savedText - As it is in the file
 * @property {number[]} breakpoints - The numbers of the lines. They are not in the file
 * @property {FileSystemFileHandle|null} handle - Only in the browsers which can write to the same file again
 */

/** @returns {Script} */
export const createScript = (name) => ({ name, savedName: null, text: "", savedText: "", breakpoints: [], handle: null });

/** A name for a file, with its extension */
export const getScriptName = (name) => (name.toLowerCase().endsWith(EXTENSION) ? name : `${name}${EXTENSION}`);

/** Whether the file is not as the script, or has another name */
export const isScriptChanged = ({ name, savedName, text, savedText }) =>
  !isSameText(text, savedText) || (savedName !== null && name !== savedName);

// The changes of the last scripts, one after the other: each opens the database again
let writing = Promise.resolve();

/** Remembers a script as the last one of a story */
export function rememberScript(storyId, script) {
  // reactive arrays cannot be stored
  const row = { ...script, breakpoints: [...script.breakpoints] };
  writing = writing
    .catch(() => {})
    .then(() => withStore((store, toPromise) => toPromise(store.put(row, storyId))));
  return writing;
}

/**
 * The last script of a story, read again from its file if it can be done and there are no unsaved changes
 * @param {string} defaultName - Of a new script, if there is no last one
 * @returns {Promise<Script>}
 */
export async function getLastScript(storyId, defaultName) {
  await writing.catch(() => {});
  const last = await withStore((store, toPromise) => toPromise(store.get(storyId)));
  if (!last) return createScript(defaultName);
  const script = { ...createScript(defaultName), ...last, name: last.name ?? defaultName };
  if (!script.handle || isScriptChanged(script)) return script;
  try {
    if (!(await isAllowed(script.handle, "read"))) return script;
    const text = normalizeText(await (await script.handle.getFile()).text());
    // the blank line which was added at the end is not a change
    return isSameText(text, script.text) ? script : { ...script, text, savedText: text };
  } catch (error) {
    // e.g. the file was moved: its last text is still here
    webLog(LogLevel.WARNING, "Unable to read the last script again:", error);
    return { ...script, handle: null, savedName: null, savedText: "" };
  }
}

/** Lets the user choose a file. Rejects with an AbortError if the user changes idea */
export async function openScript() {
  const { file, handle } = await chooseFile(EXTENSION);
  const { name } = file;
  const text = normalizeText(await file.text());
  return { ...createScript(name), savedName: name, text, savedText: text, handle };
}

/**
 * Saves a script in its file, or in a new one if it has none, or if its name was changed. Rejects with an AbortError if the
 * user changes idea
 * @param {Script} script
 * @returns {Promise<Object>} What changes in the script: the user can write in it in the meantime
 */
export async function saveScript({ name, savedName, text, handle }, { isNewFile = false } = {}) {
  if (!isNewFile && handle && name === savedName && (await isAllowed(handle, "readwrite"))) {
    await writeFile(handle, text);
    return { savedText: text };
  }
  const newHandle = await saveToFile(name, EXTENSION, text);
  const newName = newHandle?.name ?? name;
  return { name: newName, savedName: newName, savedText: text, handle: newHandle };
}
