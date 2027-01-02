/**
 * Shared utility functions for edit forms
 */

/** Sent to the modal before its form is replaced by the one of another entity: the open form can cancel it */
export const REPLACE_FORM_EVENT = "replace-form";

/**
 * What a thing or a character has when it is added from the form of the location, or of the owner of the inventory, where it is
 * @param {"thing" | "character"} type
 * @param {{ LocationId: number, folder?: string }} place
 */
export const createDraft = (type, { LocationId, folder }) => ({
  LocationId,
  folder: folder || "",
  visible: true,
  ...(type === "thing" ? { takeable: true, droppable: true } : {}),
});

/**
 * An entity as its form shows it before the user edits it: a new one added to a folder starts with some defaults
 * @param {"thing" | "character"} type
 * @param {object | null} entity - A saved entity is returned as it is
 * @param {Array<{ id: number, folder?: string }>} locations
 * @param {Set<number>} hiddenIds - The locations which are not places
 */
export function withDraftDefaults(type, entity, locations, hiddenIds) {
  if (!entity || entity.id || !entity.folder?.trim()) return entity;
  // the first location in the same folder, unless it was added from the form of its location
  const LocationId =
    entity.LocationId || locations.find(({ id, folder }) => folder === entity.folder && !hiddenIds.has(id))?.id;
  return { ...entity, ...createDraft(type, { LocationId, folder: entity.folder }) };
}

/**
 * Setup modal reset handler that resets state when modal closes
 * @param {Function} resetStateFn - Function to reset all state variables
 * @param {string} modalId - ID of the modal element (default: "editModalCanvas")
 * @returns {() => void} Cleanup function to remove event listener
 */
export function setupModalReset(resetStateFn, modalId = "editModalCanvas") {
  const handleModalHidden = () => {
    resetStateFn();
  };
  
  const modalElement = document.getElementById(modalId);
  
  // @ts-ignore - Bootstrap is available globally
  if (modalElement && typeof bootstrap !== "undefined") {
    modalElement.addEventListener("hidden.bs.offcanvas", handleModalHidden);
    
    // Return cleanup function
    return () => {
      modalElement.removeEventListener("hidden.bs.offcanvas", handleModalHidden);
    };
  }
  
  return () => {}; // No-op cleanup if modal not found
}

/**
 * Create a status equality checker function
 * @param {string[]} fields - Array of field names to compare
 * @param {string[]} [inheritedFields] - Those which are true, false, or null if they are inherited. In the initial status
 *   null is the same as false
 * @returns {Function} Equality checker function
 */
export function createStatusEqualityChecker(fields, inheritedFields = []) {
  const getInherited = (status, field) => status[field] ?? (status.label === "initial" ? false : null);
  return function statusesEqual(a, b) {
    if (!a && !b) return true;
    if (!a || !b) return false;
    if (a.length !== b.length) return false;
    
    const sortedA = a.slice().sort((x, y) => (x.id || 0) - (y.id || 0));
    const sortedB = b.slice().sort((x, y) => (x.id || 0) - (y.id || 0));
    
    for (let i = 0; i < sortedA.length; i++) {
      // Always check id
      if (sortedA[i].id !== sortedB[i].id) {
        return false;
      }
      
      // Check all specified fields
      for (const field of fields) {
        // A field which was never saved is the same as an empty one
        if ((sortedA[i][field] || "") !== (sortedB[i][field] || "")) {
          return false;
        }
      }
      if (inheritedFields.some((field) => getInherited(sortedA[i], field) !== getInherited(sortedB[i], field))) {
        return false;
      }
    }
    return true;
  };
}

/**
 * Whether a status was added by the user and not saved yet. Until then it has a temporary negative id
 * @param {number|null} [id]
 * @returns {boolean}
 */
export const isUnsavedStatusId = (id) => id != null && id < 0;

/**
 * Get what is wrong with the label of an unsaved status. Labels identify the statuses and name their images
 * @param {{id: number, label?: string}} status
 * @param {Array<{id: number, label?: string}>} statuses - All the statuses of the entity
 * @returns {string} The error, or an empty string
 */
export function getStatusLabelError(status, statuses) {
  if (!isUnsavedStatusId(status.id)) return "";
  const label = (status.label || "").trim();
  if (!label) return "Label is required";
  const isUsed = statuses.some((s) => s.id !== status.id && (s.label || "").trim() === label);
  return isUsed ? "Label already used" : "";
}

/**
 * The operations which save the statuses of an entity, for saveChanges
 * @param {string} type - e.g. 'thing-status'
 * @param {Array<{id: number}>} savedStatuses - The statuses which the entity has in the store
 * @param {Array<{id: number}>} statuses - Those in the form, with only the fields to save
 */
export const getStatusOperations = (type, savedStatuses, statuses) => [
  ...statuses.map((data) => ({ action: "save", type, data })),
  ...savedStatuses
    .filter(({ id }) => !statuses.some((status) => status.id === id))
    .map(({ id }) => ({ action: "delete", type, id })),
];
