export function ucFirst(str) {
  return str.substring(0, 1).toUpperCase() + str.substring(1);
}

/** The ids of the locations which are the inventory of a character */
export const getInventoryIds = (characters) => new Set((characters ?? []).map(({ InventoryId }) => InventoryId));

/** Whether an entity is the main character of the story, which refers to it by name */
export const isMainCharacter = (type, entity, story) =>
  type === "character" && Boolean(entity?.name) && entity.name === story?.mainCharacterName;

/** The entities in alphabetical order. The words have a text instead of a name */
export function sortEntities(entities, useText = false) {
  const getKey = (entity) => ((useText ? entity.text : entity.name) || "").toLowerCase();
  return [...entities].sort((a, b) => getKey(a).localeCompare(getKey(b)));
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