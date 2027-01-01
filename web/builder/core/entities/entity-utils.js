import { webLog, LogLevel } from "../../../../aftertaste/brew/engine/utils/log.js";
import { mainAPI } from "../../../main/main-worker.js";
import { dataMap } from "../db/data-map.svelte.js";
import { liveMode } from "../live-mode.svelte.js";
import { toast } from "../toast.svelte.js";
import { unsavedChanges } from "../unsaved-changes.svelte.js";

/** To be called after each change of the story in the worker. The button which saves the .zip appears next to the title */
export function notifySaved() {
  unsavedChanges.add();
}

/**
 * If the edit modal is showing the draft which was just saved, makes it show the created entity
 * @param {string} type - The type of the saved entity
 * @param {number} savedId
 */
function showCreatedEntityInModal(type, savedId) {
  const modal = document.getElementById("entityEditModal");
  // The modal types have spaces instead of dashes ('text group'). The user may have opened another entity in the meantime
  if (modal.type?.replace(/ /g, "-") !== type || modal.entity?.id) return;
  modal.entity = dataMap.get(type).find((row) => row.id === savedId);
}

/**
 * Saves everything that a click of the user changes, with one call. If something is wrong nothing is saved, and the
 * user sees why
 * @param {Object[]} operations - See saveChanges in entity-writer.js in the engine
 * @param {string} [failure] - What to say if it fails
 * @returns {Promise<boolean>} - True if everything was saved
 */
export async function saveChanges(operations, failure = "Failed to save") {
  // the folders must open, and are not a part of the game
  if (liveMode.isOn && operations.some(({ action }) => action !== "set-folder-expansion")) {
    alert(`${failure}: the story cannot be changed while the builder shows a game`);
    return false;
  }
  try {
    const response = await mainAPI.saveChanges(operations);
    dataMap.apply(response);
    // the story has the name of its main character, and which folders are expanded
    if (response.story) dataMap.set("story", response.story);
    operations.forEach(({ action, type, data }, i) => {
      if (action === "save" && !data.id) showCreatedEntityInModal(type, response.savedIds[i]);
    });
    notifySaved();
    return true;
  } catch (error) {
    webLog(LogLevel.ERROR, `${failure}:`, error);
    alert(`${failure}: ${error.message}`);
    return false;
  }
}

/**
 * Saves an entity of any type
 * @param {string} type - e.g. 'word' or 'thing-status': see entity-types.js in the engine
 * @param {Object} data - The data to save, without an id to create a new entity
 * @param {string} [failure] - What to say if it fails
 * @returns {Promise<boolean>} - True if it was saved
 */
export const saveEntity = (type, data, failure) => saveChanges([{ action: "save", type, data }], failure);

/** Undoes or does again a step of the history of the engine, and says which one. Does nothing if there is none */
async function travel(name, failure, { icon, done }) {
  if (liveMode.isOn) {
    alert(`${failure}: the story cannot be changed while the builder shows a game`);
    return;
  }
  try {
    const response = await mainAPI[name]();
    if (!response) return;
    // the form is closed, but it still has its last entity, and the images which were there
    const modal = document.getElementById("entityEditModal");
    modal.type = undefined;
    modal.entity = null;
    dataMap.apply(response);
    dataMap.set("story", response.story);
    notifySaved();
    toast.show(icon, `${done}: ${response.label}`);
  } catch (error) {
    webLog(LogLevel.ERROR, `${failure}:`, error);
    alert(`${failure}: ${error.message}`);
  }
}

export const undo = () => travel("undo", "Failed to undo", { icon: "arrow-counterclockwise", done: "Undone" });

export const redo = () => travel("redo", "Failed to redo", { icon: "arrow-clockwise", done: "Redone" });
