export function ucFirst(str) {
  return str.substring(0, 1).toUpperCase() + str.substring(1);
}

/** Whether an entity is the main character of the story, which refers to it by name */
export const isMainCharacter = (type, entity, story) =>
  type === "character" && Boolean(entity?.name) && entity.name === story?.mainCharacterName;

/** The entities in alphabetical order. The words have a text instead of a name */
export function sortEntities(entities, useText = false) {
  const getKey = (entity) => ((useText ? entity.text : entity.name) || "").toLowerCase();
  return [...entities].sort((a, b) => getKey(a).localeCompare(getKey(b)));
}

/** The words with the same key are one word for the user: a synonym of different names, with a row for each of them */
const getWordKey = ({ id, type, text, reserved }) =>
  type === "name" && text && !reserved ? text.trim().toLowerCase() : id;

const isCanonical = ({ id, CanonicalId }) => id === CanonicalId;

/** The row which stands for all those of a word: the one which is a name by itself, or the oldest */
const findMainRow = (rows) => rows.find(isCanonical) ?? rows.reduce((a, b) => (b.id < a.id ? b : a));

/** All the rows of a word, starting from the main one */
export function getWordRows(word, words) {
  const rows = words.filter((other) => getWordKey(other) === getWordKey(word));
  if (rows.length === 0) return [word];
  const main = findMainRow(rows);
  return [main, ...rows.filter((row) => row !== main)];
}

/** The main row of each word which has at least one of these rows */
export function mergeWordRows(rows, words) {
  const byKey = Map.groupBy(words, getWordKey);
  return [...new Set(rows.map((row) => findMainRow(byKey.get(getWordKey(row)) ?? [row])))];
}

/**
 * Hides the Bootstrap Offcanvas modal with the specified ID.
 * @param {string} modalId - The ID of the modal element (default: "editModalCanvas")
 */
export function hideEditModal(modalId = "editModalCanvas") {
  const element = document.getElementById(modalId);
  // @ts-ignore - Bootstrap is available globally
  if (element && typeof bootstrap !== "undefined") {
    // @ts-ignore - Bootstrap is available globally
    const offcanvasInstance = bootstrap.Offcanvas.getInstance(element);
    if (offcanvasInstance) {
      offcanvasInstance.hide();
    }
  }
}

export function setEditModalSize(size) {
  // @ts-ignore - jQuery is available globally
  $("#editModalCanvas").removeClass("sm md lg xl").addClass(size);
}