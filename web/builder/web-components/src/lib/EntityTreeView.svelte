<svelte:options customElement="{{
  tag: "bwc-entity-tree-view",
  shadow: "none"
}}" />

<script>
import { getAutomaticVariables } from "../../../core/automatic-variables.js";
import { liveMode } from "../../../core/live-mode.svelte.js";
import { dataMap } from "../../../core/db/data-map.svelte.js";
import { saveChanges } from "../../../core/entities/entity-utils.js";
import EntityButton from './EntityButton.svelte';
import EntityIcon from './EntityIcon.svelte';
import { getStatusTexts, isEmptyQuery, searchEntities } from './entity-search.js';
import { getHiddenLocationIds } from '../../../../../aftertaste/brew/engine/adb/containers.js';
import { mergeWordRows, sortEntities } from './utils.js';
import { onMount } from 'svelte';
import { createReactivePreference } from './preferences-reactive.js';

let {
  locations = [],
  things = [],
  characters = [],
  words = [],
  textGroups = [],
  variables = [],
  entityFolders = [],
  folderExpansion = {},
  loading = false,
  edit = (name, type, entity) => {}
} = $props();

// Ensure all inputs are arrays
const locationsArray = $derived(Array.isArray(locations) ? locations : []);
const thingsArray = $derived(Array.isArray(things) ? things : []);
const charactersArray = $derived(Array.isArray(characters) ? characters : []);
const wordsArray = $derived(Array.isArray(words) ? words : []);
const textGroupsArray = $derived(Array.isArray(textGroups) ? textGroups : []);
const variablesArray = $derived(Array.isArray(variables) ? variables : []);
// They are not entities, and their names are their ids
const automaticVariables = $derived(getAutomaticVariables().map((variable) => ({ id: variable.name, ...variable })));
const entityFoldersArray = $derived(Array.isArray(entityFolders) ? entityFolders : []);

// Preference for showing inventory locations
let showInventoryLocations = $state(false);

// Set up reactive preference
const showInventoryLocationsPref = createReactivePreference(
  "builder.show-inventory-locations",
  false,
  (value) => { showInventoryLocations = value; }
);

// Preference for showing reserved words
let showReservedWords = $state(false);

// Set up reactive preference
const showReservedWordsPref = createReactivePreference(
  "builder.show-reserved-words",
  false,
  (value) => { showReservedWords = value; }
);

// Preference for showing protected words
let showProtectedWords = $state(false);

// Set up reactive preference
const showProtectedWordsPref = createReactivePreference(
  "builder.show-protected-words",
  false,
  (value) => { showProtectedWords = value; }
);

// Initialize preference on mount
onMount(() => {
  showInventoryLocationsPref.setup();
  showReservedWordsPref.setup();
  showProtectedWordsPref.setup();
  return () => {
    showInventoryLocationsPref.cleanup();
    showReservedWordsPref.cleanup();
    showProtectedWordsPref.cleanup();
  };
});

// Filter function for the inventories and the contents of the things
const hiddenIds = $derived(getHiddenLocationIds(charactersArray, thingsArray));
const isHiddenLocation = ({ id }) => hiddenIds.has(id);

// Filter for words (exclude reserved and protected ones based on the preferences)
// A word which is both reserved and protected is shown only if both preferences are enabled
const wordFilter = (entity) =>
  (showReservedWords || !entity.reserved) && (showProtectedWords || !entity.protected);

// The search
let query = $state("");
let searchInput = $state(null);
// The folders collapsed during the search, which expands them all without changing the story
let collapsedInSearch = $state.raw(new Set());

const isSearching = $derived(!isEmptyQuery(query));

/** What the search finds, as "type id", or null if there is no search */
const found = $derived.by(() => {
  if (!isSearching) return null;
  const rows = {
    locations: locationsArray,
    things: thingsArray,
    characters: charactersArray,
    words: wordsArray.filter(wordFilter),
    textGroups: textGroupsArray,
    variables: variablesArray,
    automaticVariables,
    locationStatuses: dataMap.get("location-status"),
    thingStatuses: dataMap.get("thing-status"),
    characterStatuses: dataMap.get("character-status"),
    statusTexts: getStatusTexts((type) => dataMap.get(type)),
    texts: dataMap.get("text"),
  };
  // the inventories are hidden by their preference
  const results = searchEntities(query, rows, { withInventories: true });
  return new Set(results.map(({ type, entity }) => `${type} ${entity.id}`));
});

const filterFound = (type, entities) => (found ? entities.filter(({ id }) => found.has(`${type} ${id}`)) : entities);

const setQuery = (text) => {
  query = text;
  collapsedInSearch = new Set();
};

const clearSearch = () => {
  setQuery("");
  searchInput.focus();
};

// What is shown: the functions which change the folders need all the entities instead
const shownLocations = $derived(
  filterFound("location", showInventoryLocations ? locationsArray : locationsArray.filter((loc) => !isHiddenLocation(loc)))
);
const shownThings = $derived(filterFound("thing", thingsArray));
const shownCharacters = $derived(filterFound("character", charactersArray));
const shownWords = $derived(filterFound("word", wordsArray));
const shownTextGroups = $derived(filterFound("text-group", textGroupsArray));
const shownVariables = $derived(filterFound("variable", variablesArray));
const shownAutomaticVariables = $derived(filterFound("automatic-variable", automaticVariables));

// Drag and drop state
let dragOverFolderPath = $state(null);
let isDraggingFolder = $state(false);

// Toggle folder expand/collapse
function toggleFolder(folderPath) {
  if (isSearching) {
    collapsedInSearch = collapsedInSearch.symmetricDifference(new Set([folderPath]));
    return;
  }
  return saveChanges([setExpansion({ [folderPath]: !isSavedExpanded(folderPath) })], "Failed to save the status of the folder");
}

// The statuses are saved in the story, which sends them back in folderExpansion
const setExpansion = (statuses) => ({ action: "set-folder-expansion", statuses });

/** The operations which expand a folder where something is added: none if it is expanded, or if it is not a folder */
const expandOperations = (folderPath) =>
  folderPath && folderPath !== "__others__" && !isSavedExpanded(folderPath) ? [setExpansion({ [folderPath]: true })] : [];

// Check if folder is expanded: it is, unless the story says that it is not
const isSavedExpanded = (folderPath) => folderExpansion?.[folderPath] !== false;

/** As it is shown */
const isExpanded = (folderPath) => (isSearching ? !collapsedInSearch.has(folderPath) : isSavedExpanded(folderPath));

/** The folders which contain something, also in their subfolders */
const withoutEmptyFolders = (tree) =>
  Object.fromEntries(
    Object.entries(tree)
      .map(([name, folder]) => [name, { ...folder, children: withoutEmptyFolders(folder.children) }])
      .filter(([, { children, locations, things, characters }]) =>
        [Object.keys(children), locations, things, characters].some(({ length }) => length > 0)
      )
  );

// Build folder tree structure from EntityFolder entities
const folderTree = $derived.by(() => {
  const tree = {};
  
  // First, build tree structure from EntityFolder entities
  entityFoldersArray.forEach(folderEntity => {
    const path = folderEntity.path || "";
    if (path) {
      const pathParts = path.split("/").filter(p => p.trim() !== "");
      let current = tree;
      
      for (let i = 0; i < pathParts.length; i++) {
        const part = pathParts[i];
        if (!current[part]) {
          current[part] = { 
            path: pathParts.slice(0, i + 1).join("/"),
            children: {},
            locations: [],
            things: [],
            characters: [],
            entityFolder: null
          };
        }
        if (i === pathParts.length - 1) {
          // Last part - this is the folder itself
          current[part].entityFolder = folderEntity;
        } else {
          // Not the last part - move into children for nested folders
          current = current[part].children;
        }
      }
    }
  });
  
  // Then, match entities to folders by comparing their folder property with EntityFolder path
  const processEntity = (entity, type) => {
    const folder = entity.folder || "";
    if (folder) {
      // Find matching folder in tree
      const findFolder = (node, targetPath) => {
        for (const key in node) {
          const folderNode = node[key];
          if (folderNode.path === targetPath) {
            return folderNode;
          }
          // Check children recursively
          const found = findFolder(folderNode.children, targetPath);
          if (found) return found;
        }
        return null;
      };
      
      const folderNode = findFolder(tree, folder);
      if (folderNode) {
        folderNode[type].push(entity);
      }
    }
  };
  
  shownLocations.forEach(loc => processEntity(loc, "locations"));
  shownThings.forEach(thing => processEntity(thing, "things"));
  shownCharacters.forEach(char => processEntity(char, "characters"));
  
  return isSearching ? withoutEmptyFolders(tree) : tree;
});

// Get entities without folders
const entitiesWithoutFolders = $derived.by(() => {
  return {
    locations: shownLocations.filter(e => !e.folder || e.folder.trim() === ""),
    things: shownThings.filter(e => !e.folder || e.folder.trim() === ""),
    characters: shownCharacters.filter(e => !e.folder || e.folder.trim() === ""),
    words: shownWords,
    textGroups: shownTextGroups,
    variables: shownVariables,
    automaticVariables: shownAutomaticVariables
  };
});

const hasOthers = $derived(Object.values(entitiesWithoutFolders).some(({ length }) => length > 0));

// Check if there are any entities at all (including EntityFolder entities), also if the search hides them
const hasAnyEntities = $derived(
  [entityFoldersArray, locationsArray, thingsArray, charactersArray, wordsArray, textGroupsArray, variablesArray].some(
    ({ length }) => length > 0
  )
);

// Edit handlers
const locationEdit = (entity) => {
  edit(entity.name, "location", entity);
};

const thingEdit = (entity) => {
  edit(entity.name, "thing", entity);
};

const characterEdit = (entity) => {
  edit(entity.name, "character", entity);
};

const wordEdit = (entity) => {
  edit(entity.text, "word", entity);
};

const textgroupEdit = (entity) => {
  edit(entity.name, "text group", entity);
};

const variableEdit = (entity) => {
  edit(entity.name, "variable", entity);
};

const automaticVariableEdit = (entity) => {
  edit(entity.name, "automatic variable", entity);
};

// Add handlers - create new entities with folder set. They end the search, which could hide the new entity
const addLocation = (folderPath) => {
  const newEntity = folderPath ? { id: null, folder: folderPath } : null;
  setQuery("");
  edit("", "location", newEntity);
};

const addThing = (folderPath) => {
  const newEntity = folderPath ? { id: null, folder: folderPath } : null;
  setQuery("");
  edit("", "thing", newEntity);
};

const addCharacter = (folderPath) => {
  const newEntity = folderPath ? { id: null, folder: folderPath } : null;
  setQuery("");
  edit("", "character", newEntity);
};

// Close the dropdown menu of an item, if event is provided
const closeMenu = (event) => {
  // @ts-ignore
  if (event && event.target && typeof bootstrap !== 'undefined') {
    const dropdownElement = event.target.closest('.dropdown');
    if (dropdownElement) {
      const dropdownToggle = dropdownElement.querySelector('[data-bs-toggle="dropdown"]');
      if (dropdownToggle) {
        // @ts-ignore
        const dropdown = bootstrap.Dropdown.getInstance(dropdownToggle) || new bootstrap.Dropdown(dropdownToggle);
        dropdown.hide();
      }
    }
  }
};

const addSubfolder = async (parentFolderPath, event = null) => {
  closeMenu(event);

  // Prompt user for folder name
  const folderName = prompt("Enter folder name:");
  if (!folderName || folderName.trim() === "") {
    return;
  }
  
  setQuery(""); // it would hide the empty folder

  // Construct the new folder path
  const newFolderPath = parentFolderPath 
    ? `${parentFolderPath}/${folderName.trim()}`
    : folderName.trim();
  
  // The parent folder is expanded, so that the new subfolder is visible
  const folder = { id: null, path: newFolderPath };
  await saveChanges(
    [{ action: "save", type: "entity-folder", data: folder }, ...expandOperations(parentFolderPath)],
    "Failed to create folder"
  );
};

/** What is in a folder and in its subfolders, e.g. ["1 subfolder", "3 things"] */
const describeContents = (folderPath) => {
  const isInside = (path) => (path || "").startsWith(`${folderPath}/`);
  const count = (entities) => entities.filter(({ folder }) => folder === folderPath || isInside(folder)).length;
  // the hidden ones follow their characters and things
  return Object.entries({
    subfolder: new Set(entityFoldersArray.map(({ path }) => path).filter(isInside)).size,
    location: count(locationsArray.filter(({ id }) => !hiddenIds.has(id))),
    thing: count(thingsArray),
    character: count(charactersArray),
  })
    .filter(([, number]) => number > 0)
    .map(([name, number]) => `${number} ${name}${number > 1 ? "s" : ""}`);
};

const deleteFolder = async (folderPath, event) => {
  closeMenu(event);
  const contents = describeContents(folderPath);
  const question = `The folder "${folderPath}" contains ${contents.join(", ")}, which will be deleted as well. Are you sure you want to delete it?`;
  if (contents.length > 0 && !confirm(question)) return;
  await saveChanges([{ action: "delete-folder", path: folderPath }], "Failed to delete the folder");
};

const renameFolder = async (folder, event) => {
  closeMenu(event);
  const { path: oldPath, entityFolder } = folder;
  const parts = oldPath.split("/");
  const oldName = parts.pop();
  const newName = prompt("Enter the new folder name:", oldName)?.trim();
  if (!newName || newName === oldName) return;
  if (newName.includes("/")) {
    alert('The name of a folder cannot contain "/"');
    return;
  }
  const newPath = [...parts, newName].join("/");
  if (folderExists(newPath)) {
    alert(`Failed to rename the folder: folder "${newPath}" already exists`);
    return;
  }
  await moveFolder(entityFolder ?? { id: null }, oldPath, newPath, { errorMessage: "Failed to rename the folder" });
};

const addWord = () => {
  setQuery("");
  edit("", "word", null);
};

const addTextGroup = () => {
  setQuery("");
  edit("", "text group", null);
};

const addVariable = () => {
  setQuery("");
  edit("", "variable", null);
};

/** A folder can also exist only as the parent of others, which the worker does not check */
const folderExists = (folderPath) => entityFoldersArray.some(({ path }) => `${path}/`.startsWith(`${folderPath}/`));

// Drag and drop handlers for entities
function handleDragOver(event, folderPath) {
  event.preventDefault();
  event.stopPropagation();
  event.dataTransfer.dropEffect = 'move';
  dragOverFolderPath = folderPath;
}

// Drag handlers for folders
let hasDraggedFolder = $state(false);

function handleFolderDragStart(event, folderEntity, folderPath) {
  // Only allow dragging if we have a valid path
  if (!folderPath) {
    event.preventDefault();
    return;
  }
  
  // Try to find the EntityFolder entity
  let entityFolder = folderEntity;
  
  // First try from the prop (entityFoldersArray)
  if (!entityFolder) {
    entityFolder = entityFoldersArray.find(f => f.path === folderPath);
  }
  
  // If still not found, try from dataMap
  if (!entityFolder) {
    const allFolders = dataMap.get('entity-folder') || [];
    entityFolder = allFolders.find(f => f.path === folderPath);
  }
  
  // If still no entityFolder, create a minimal one for dragging
  // This can happen if the folder exists in the tree but EntityFolder wasn't created yet
  if (!entityFolder) {
    // Create a temporary entityFolder object with just the path
    // The backend will handle creating it if needed when we save
    entityFolder = {
      id: null,
      path: folderPath
    };
  }
  
  isDraggingFolder = true;
  hasDraggedFolder = false;
  
  // Store folder data in the drag event
  const dragData = {
    dragType: 'folder',
    folderEntity: entityFolder,
    folderPath: folderPath
  };
  
  event.dataTransfer.setData('application/json', JSON.stringify(dragData));
  event.dataTransfer.effectAllowed = 'move';
  
  // Prevent folder toggle click
  event.stopPropagation();
}

function handleFolderDrag() {
  hasDraggedFolder = true;
}

function handleFolderDragEnd() {
  isDraggingFolder = false;
  dragOverFolderPath = null;
  // Reset hasDraggedFolder after a short delay to allow drop to complete
  setTimeout(() => {
    hasDraggedFolder = false;
  }, 100);
}

function handleDragEnter(event, folderPath) {
  event.preventDefault();
  event.stopPropagation();
  dragOverFolderPath = folderPath;
}

function handleDragLeave(event) {
  event.preventDefault();
  event.stopPropagation();
  // Only clear if we're actually leaving the folder bar (not entering a child)
  const rect = event.currentTarget.getBoundingClientRect();
  const x = event.clientX;
  const y = event.clientY;
  if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
    dragOverFolderPath = null;
  }
}

/** The background of the panel takes the folders out of their parent. What is inside a folder is not background */
const isRootDrop = (event) => isDraggingFolder && !event.target.closest(".folder-content");

function handleRootDragOver(event) {
  if (isRootDrop(event)) handleDragOver(event, "");
  else dragOverFolderPath = null;
}

function handleRootDrop(event) {
  if (isRootDrop(event)) return handleDrop(event, "");
}

async function handleDrop(event, targetFolderPath) {
  event.preventDefault();
  event.stopPropagation();
  dragOverFolderPath = null;
  
  try {
    // Extract drag data from drag event
    const dragDataJson = event.dataTransfer.getData('application/json');
    if (!dragDataJson) {
      return;
    }
    
    const dragData = JSON.parse(dragDataJson);
    
    // Check if this is a folder drag or entity drag
    if (dragData.dragType === 'folder') {
      await handleFolderDrop(dragData, targetFolderPath);
    } else {
      // Handle entity drop (existing logic)
      await handleEntityDrop(dragData, targetFolderPath);
    }
  } catch (error) {
    console.error("Error handling drop:", error);
    alert(`Error handling drop: ${error.message}`);
  }
}

async function handleEntityDrop(dragData, targetFolderPath) {
  const { entityType, entity } = dragData;
  
  if (!entityType || !entity || !['location', 'thing', 'character'].includes(entityType)) {
    return;
  }
  
  // Determine target folder path
  // If targetFolderPath is "__others__", set folder to empty string
  const newFolderPath = targetFolderPath === "__others__" ? "" : targetFolderPath;
  
  // Check if entity is already in the target folder (skip if same)
  const currentFolder = entity.folder || "";
  if (currentFolder === newFolderPath) {
    return; // No change needed
  }
  
  // Update entity's folder property
  const updatedEntity = {
    ...entity,
    folder: newFolderPath
  };
  
  await saveChanges(
    [{ action: "save", type: entityType, data: updatedEntity }, ...expandOperations(targetFolderPath)],
    "Failed to move entity to folder"
  );
}

async function handleFolderDrop(dragData, targetFolderPath) {
  const { folderEntity, folderPath: oldPath } = dragData;
  
  if (!oldPath) {
    return;
  }
  
  // Find or create the EntityFolder entity if it wasn't provided
  let entityFolder = folderEntity;
  if (!entityFolder || !entityFolder.id) {
    // Try to find existing EntityFolder from entityFoldersArray prop
    entityFolder = entityFoldersArray.find(f => f.path === oldPath);
    
    // If still not found, try from dataMap
    if (!entityFolder) {
      const allFolders = dataMap.get('entity-folder') || [];
      entityFolder = allFolders.find(f => f.path === oldPath);
    }
    
    // If still not found, create a minimal one (will be created by backend)
    if (!entityFolder) {
      entityFolder = {
        id: null,
        path: oldPath
      };
    }
  }
  
  // Calculate new path
  // Extract folder name from old path (last part)
  const pathParts = oldPath.split("/").filter(p => p.trim() !== "");
  const folderName = pathParts[pathParts.length - 1];
  
  let newPath;
  if (targetFolderPath && targetFolderPath !== "__others__") {
    // Dropped on another folder - make it a subfolder
    newPath = `${targetFolderPath}/${folderName}`;
  } else {
    // Dropped on the background or on "other entities" - it is no longer inside another folder
    newPath = folderName;
  }
  
  // Normalize path (remove duplicate slashes, etc.)
  newPath = newPath.replace(/\/+/g, "/").replace(/^\/+|\/+$/g, "");
  
  // Validate the move
  // Prevent dropping folder into itself
  if (newPath === oldPath) {
    return; // No change needed
  }
  
  // Prevent dropping folder into its own children
  // Check if new path starts with old path + "/"
  if (newPath.startsWith(oldPath + "/")) {
    return;
  }
  
  if (folderExists(newPath)) {
    alert(`Failed to move folder: folder "${newPath}" already exists`);
    return;
  }
  
  await moveFolder(entityFolder, oldPath, newPath, {
    operations: expandOperations(targetFolderPath),
    errorMessage: "Failed to move folder",
  });
}

/** Changes the path of a folder, with those of its subfolders and of their entities. `operations` are saved with it */
async function moveFolder(entityFolder, oldPath, newPath, { operations = [], errorMessage }) {
  // Calculate path prefix for updating entities and subfolders
  const oldPathPrefix = oldPath + "/";
  const newPathPrefix = newPath + "/";
  
  // Update all entities in the moved folder and its subfolders
  const locations = dataMap.get('location') || [];
  const things = dataMap.get('thing') || [];
  const characters = dataMap.get('character') || [];
  const allFolders = dataMap.get('entity-folder') || [];
  
  // Find and update entities
  const entitiesToUpdate = [];
  
  // Helper function to update path prefix
  const updatePath = (currentPath) => {
    if (currentPath === oldPath) {
      // Exact match - replace with new path
      return newPath;
    } else if (currentPath.startsWith(oldPathPrefix)) {
      // Path starts with old path prefix - replace prefix
      return newPathPrefix + currentPath.substring(oldPathPrefix.length);
    }
    return currentPath; // No change needed
  };
  
  // Find locations
  locations.forEach(loc => {
    const folder = loc.folder || "";
    if (folder === oldPath || folder.startsWith(oldPathPrefix)) {
      const newFolder = updatePath(folder);
      entitiesToUpdate.push({ type: 'location', entity: { ...loc, folder: newFolder } });
    }
  });
  
  // Find things
  things.forEach(thing => {
    const folder = thing.folder || "";
    if (folder === oldPath || folder.startsWith(oldPathPrefix)) {
      const newFolder = updatePath(folder);
      entitiesToUpdate.push({ type: 'thing', entity: { ...thing, folder: newFolder } });
    }
  });
  
  // Find characters
  characters.forEach(char => {
    const folder = char.folder || "";
    if (folder === oldPath || folder.startsWith(oldPathPrefix)) {
      const newFolder = updatePath(folder);
      entitiesToUpdate.push({ type: 'character', entity: { ...char, folder: newFolder } });
    }
  });
  
  // The folder itself, then its subfolders - only the existing ones (with id)
  const foldersToUpdate = [{ ...entityFolder, path: newPath }];
  allFolders.forEach(folder => {
    const path = folder.path || "";
    if (path.startsWith(oldPathPrefix)) {
      const newFolderPath = updatePath(path);
      // Only update folders that have an id (existing folders)
      // New folders will be created automatically by the backend when entities are saved
      if (folder.id) {
        foldersToUpdate.push({ ...folder, path: newFolderPath });
      }
    }
  });
  
  // The moved folders stay expanded or collapsed as they were
  const movedStatuses = {};
  for (const [path, status] of Object.entries(folderExpansion ?? {})) {
    if (path !== updatePath(path)) {
      movedStatuses[path] = null;
      movedStatuses[updatePath(path)] = status;
    }
  }
  
  // The folders go first, because saving an entity creates its folder if there is none with the new path
  await saveChanges(
    [
      ...foldersToUpdate.map((data) => ({ action: "save", type: "entity-folder", data })),
      ...entitiesToUpdate.map(({ type, entity }) => ({ action: "save", type, data: entity })),
      ...(Object.keys(movedStatuses).length > 0 ? [setExpansion(movedStatuses)] : []),
      ...operations,
    ],
    errorMessage
  );
}
</script>

<style>
/* A panel as large as the map, or higher if the tree needs it: see LocationMap.svelte for the height */
.folder-tree {
  background-color: #141414; /* as the map: the dark theme of Svelte Flow */
  min-height: calc(100vh - 2 * var(--header-height) - 8px);
}

.folder-tree.drag-over {
  box-shadow: inset 0 0 0 2px rgba(218, 255, 106, 0.6);
}

/* On the line of the first folder. It stays under the title while the page scrolls: see BuilderEditor.svelte */
.search-row {
  position: sticky;
  top: calc(2 * var(--header-height) + 8px);
  z-index: 9;
  height: 0;
  pointer-events: none;
}

.search {
  width: min(280px, 50vw);
  height: max-content;
  pointer-events: auto;
}

.search input {
  padding-left: 2rem;
  padding-right: 2rem;
}

/* Not all the browsers have it: there is .search-clear instead */
.search input::-webkit-search-cancel-button {
  display: none;
}

.search-icon {
  left: 0.6rem;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
}

.folder-bar {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  width: 100%;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.2s;
  padding-left: 1rem;
}

.folder-bar:hover {
  background-color: rgba(255, 255, 255, 0.15);
}

.folder-bar.drag-over {
  background-color: rgba(218, 255, 106, 0.3);
  border-radius: 4px;
}

.folder-bar.dragging {
  opacity: 0.5;
  cursor: grabbing;
}

.folder-bar[draggable="true"] {
  cursor: grab;
}

.folder-bar[draggable="true"]:active {
  cursor: grabbing;
}

.folder-toggle {
  display: flex;
  align-items: center;
  border: 0;
  background: transparent;
  padding: 0;
  text-align: left;
  cursor: pointer;
}

.dropdown-toggle-btn {
  background: transparent;
  border: none;
  color: inherit;
  padding: 0.25rem 1rem;
  cursor: pointer;
  opacity: 0.7;
  transition: opacity 0.2s;
}

.dropdown-toggle-btn:hover {
  opacity: 1;
}

.folder-content {
  margin-left: 1.5rem;
  margin-top: 0.25rem;
  border-left: 1px solid lightgray;
  border-bottom-left-radius: 8px;
}

.entity-section {
  padding-left: 1rem;
}

.section-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: #6c757d;
}
</style>

<div
  class="folder-tree container-fluid border rounded px-0 py-2 mb-2 {dragOverFolderPath === '' ? 'drag-over' : ''}"
  role="group"
  aria-label="Folders"
  ondragover={handleRootDragOver}
  ondragleave={handleDragLeave}
  ondrop={handleRootDrop}
>
  {#if loading && !hasAnyEntities}
    <bwc-placeholder lines="6"></bwc-placeholder>
  {:else if !hasAnyEntities}
    <div class="text-center text-muted mt-5">
      <p>No entities found. Load a story to see entities organized by folder.</p>
    </div>
  {:else}
    <div class="search-row d-flex justify-content-end px-2">
      <div class="search position-relative">
        <i class="search-icon bi bi-search position-absolute text-secondary" aria-hidden="true"></i>
        <input
          type="search"
          class="form-control form-control-sm"
          placeholder="Search"
          aria-label="Search in the folders"
          autocomplete="off"
          bind:this={searchInput}
          bind:value={() => query, setQuery}
          onkeydown={(e) => e.key === "Escape" && !e.isComposing && setQuery("")}
        />
        {#if query}
          <button
            type="button"
            class="search-clear btn btn-sm position-absolute top-0 end-0"
            title="Clear the search"
            aria-label="Clear the search"
            onclick={clearSearch}><i class="bi bi-x-lg" aria-hidden="true"></i></button
          >
        {/if}
      </div>
    </div>
    {#if isSearching && !hasOthers && Object.keys(folderTree).length === 0}
      <p class="text-secondary px-3 mb-0" role="status">Nothing found</p>
    {/if}

    <!-- Recursive folder tree rendering -->
    {#snippet renderFolderTree(node, depth = 0)}
      {#each Object.keys(node).sort() as key}
        {const folder = $derived(node[key])}
        {#if folder.path}
          <div class="mb-2">
            <div 
              class="folder-bar {dragOverFolderPath === folder.path ? 'drag-over' : ''} {isDraggingFolder ? 'dragging' : ''}" 
              draggable={!liveMode.isOn}
              ondragstart={(e) => handleFolderDragStart(e, folder.entityFolder, folder.path)}
              ondrag={handleFolderDrag}
              ondragend={handleFolderDragEnd}
              onclick={(e) => {
                // Only toggle if clicking directly on the folder bar (not on child elements)
                if (e.target === e.currentTarget && !hasDraggedFolder) {
                  toggleFolder(folder.path);
                }
              }}
              onkeydown={(e) => e.key === 'Enter' || e.key === ' ' ? toggleFolder(folder.path) : null}
              ondragover={(e) => handleDragOver(e, folder.path)}
              ondragenter={(e) => handleDragEnter(e, folder.path)}
              ondragleave={handleDragLeave}
              ondrop={(e) => handleDrop(e, folder.path)}
              role="button"
              tabindex="0"
              aria-expanded={isExpanded(folder.path)}
              aria-label="Toggle folder {key}"
            >
              <button 
                type="button"
                class="folder-toggle" 
                aria-label="Toggle folder {key}"
                draggable="false"
                onclick={(e) => {
                  e.stopPropagation();
                  if (!hasDraggedFolder) {
                    toggleFolder(folder.path);
                  }
                }}
              >
                <i class="bi {isExpanded(folder.path) ? 'bi-folder2-open' : 'bi-folder'} me-2"></i>
                <span class="fw-bold">{key}</span>
              </button>
              {#if !liveMode.isOn}
              <div class="dropdown">
                <button
                  class="dropdown-toggle-btn"
                  type="button"
                  data-bs-toggle="dropdown"
                  aria-expanded="false"
                  aria-label="Folder menu"
                  draggable="false"
                  onclick={(e) => e.stopPropagation()}
                >
                  <i class="bi bi-three-dots-vertical"></i>
                </button>
                <ul class="dropdown-menu dropdown-menu-end">
                  <li>
                    <button class="dropdown-item" onclick={(e) => {e.stopPropagation(); addLocation(folder.path)}}><EntityIcon type="location" />Add location</button>
                  </li>
                  <li>
                    <button class="dropdown-item" onclick={(e) => {e.stopPropagation(); addThing(folder.path)}}><EntityIcon type="thing" />Add thing</button>
                  </li>
                  <li>
                    <button class="dropdown-item" onclick={(e) => {e.stopPropagation(); addCharacter(folder.path)}}><EntityIcon type="character" />Add character</button>
                  </li>
                  <li><hr class="dropdown-divider"></li>
                  <li>
                    <button class="dropdown-item" onclick={(e) => {e.stopPropagation(); addSubfolder(folder.path, e)}}><EntityIcon type="folder" />Add subfolder</button>
                  </li>
                  <li><hr class="dropdown-divider"></li>
                  <li>
                    <button class="dropdown-item" onclick={(e) => {e.stopPropagation(); renameFolder(folder, e)}}>Rename</button>
                  </li>
                  <li>
                    <button class="dropdown-item text-danger" onclick={(e) => {e.stopPropagation(); deleteFolder(folder.path, e)}}>Delete folder</button>
                  </li>
                </ul>
              </div>
              {/if}
            </div>
            
            {#if isExpanded(folder.path)}
              <div class="folder-content">
                <!-- Entities in this folder -->
                {#if folder.locations.length > 0}
                  <div class="entity-section">
                    <div class="section-label">Locations</div>
                    <div class="d-flex flex-wrap">
                      {#each sortEntities(folder.locations) as entity (entity.id)}
                        <EntityButton {entity} onclick={locationEdit} entityType="location" draggable={!liveMode.isOn} />
                      {/each}
                    </div>
                  </div>
                {/if}
                
                {#if folder.things.length > 0}
                  <div class="entity-section">
                    <div class="section-label">Things</div>
                    <div class="d-flex flex-wrap">
                      {#each sortEntities(folder.things) as entity (entity.id)}
                        <EntityButton {entity} onclick={thingEdit} entityType="thing" draggable={!liveMode.isOn} />
                      {/each}
                    </div>
                  </div>
                {/if}
                
                {#if folder.characters.length > 0}
                  <div class="entity-section">
                    <div class="section-label">Characters</div>
                    <div class="d-flex flex-wrap">
                      {#each sortEntities(folder.characters) as entity (entity.id)}
                        <EntityButton {entity} onclick={characterEdit} entityType="character" draggable={!liveMode.isOn} />
                      {/each}
                    </div>
                  </div>
                {/if}
                
                <!-- Recursively render child folders -->
                {#if Object.keys(folder.children).length > 0}
                  {@render renderFolderTree(folder.children, depth + 1)}
                {/if}
              </div>
            {/if}
          </div>
        {/if}
      {/each}
    {/snippet}
    
    <!-- Render root folders -->
    {@render renderFolderTree(folderTree)}
    
    <!-- Other entities folder (entities without folders) -->
    {#if hasOthers}
      <div class="mb-2">
        <div 
          class="folder-bar {dragOverFolderPath === '__others__' ? 'drag-over' : ''}"
          onclick={() => toggleFolder("__others__")}
          onkeydown={(e) => e.key === 'Enter' || e.key === ' ' ? toggleFolder("__others__") : null}
          ondragover={(e) => handleDragOver(e, "__others__")}
          ondragenter={(e) => handleDragEnter(e, "__others__")}
          ondragleave={handleDragLeave}
          ondrop={(e) => handleDrop(e, "__others__")}
          role="button"
          tabindex="0"
          aria-expanded={isExpanded("__others__")}
          aria-label="Toggle other entities folder"
        >
          <button 
            type="button"
            class="folder-toggle" 
            aria-label="Toggle other entities folder"
          >
            <i class="bi {isExpanded("__others__") ? 'bi-folder2-open' : 'bi-folder'} me-2"></i>
            <span class="fw-bold">other entities</span>
          </button>
          {#if !liveMode.isOn}
          <div class="dropdown">
            <button
              class="dropdown-toggle-btn"
              type="button"
              data-bs-toggle="dropdown"
              aria-expanded="false"
              aria-label="Folder menu"
              onclick={(e) => e.stopPropagation()}
            >
              <i class="bi bi-three-dots-vertical"></i>
            </button>
            <ul class="dropdown-menu dropdown-menu-end">
              <li>
                <button class="dropdown-item" onclick={(e) => {e.stopPropagation(); addWord()}}><EntityIcon type="word" />Add word</button>
              </li>
              <li>
                <button class="dropdown-item" onclick={(e) => {e.stopPropagation(); addTextGroup()}}><EntityIcon type="text-group" />Add text group</button>
              </li>
              <li>
                <button class="dropdown-item" onclick={(e) => {e.stopPropagation(); addVariable()}}><EntityIcon type="variable" />Add variable</button>
              </li>
              <li><hr class="dropdown-divider"></li>
              <li>
                <button class="dropdown-item" title="Add a folder which is not inside another one" onclick={(e) => {e.stopPropagation(); addSubfolder("", e)}}><EntityIcon type="folder" />Add folder</button>
              </li>
            </ul>
          </div>
          {/if}
        </div>
        
        {#if isExpanded("__others__")}
          <div class="folder-content">
            {#if entitiesWithoutFolders.locations.length > 0}
              <div class="entity-section">
                <div class="section-label">Locations</div>
                <div class="d-flex flex-wrap">
                  {#each sortEntities(entitiesWithoutFolders.locations) as entity (entity.id)}
                    <EntityButton {entity} onclick={locationEdit} entityType="location" draggable={!liveMode.isOn} />
                  {/each}
                </div>
              </div>
            {/if}
            
            {#if entitiesWithoutFolders.things.length > 0}
              <div class="entity-section">
                <div class="section-label">Things</div>
                <div class="d-flex flex-wrap">
                  {#each sortEntities(entitiesWithoutFolders.things) as entity (entity.id)}
                    <EntityButton {entity} onclick={thingEdit} entityType="thing" draggable={!liveMode.isOn} />
                  {/each}
                </div>
              </div>
            {/if}
            
            {#if entitiesWithoutFolders.characters.length > 0}
              <div class="entity-section">
                <div class="section-label">Characters</div>
                <div class="d-flex flex-wrap">
                  {#each sortEntities(entitiesWithoutFolders.characters) as entity (entity.id)}
                    <EntityButton {entity} onclick={characterEdit} entityType="character" draggable={!liveMode.isOn} />
                  {/each}
                </div>
              </div>
            {/if}
            
            {#if entitiesWithoutFolders.words.some(wordFilter)}
              <div class="entity-section">
                <div class="section-label">Words</div>
                <div class="d-flex flex-wrap">
                  {#each sortEntities(mergeWordRows(entitiesWithoutFolders.words.filter(wordFilter), wordsArray), true) as entity (entity.id)}
                    <EntityButton {entity} onclick={wordEdit} entityType="word" />
                  {/each}
                </div>
              </div>
            {/if}
            
            {#if entitiesWithoutFolders.textGroups.length > 0}
              <div class="entity-section">
                <div class="section-label">Text Groups</div>
                <div class="d-flex flex-wrap">
                  {#each sortEntities(entitiesWithoutFolders.textGroups) as entity (entity.id)}
                    <EntityButton {entity} onclick={textgroupEdit} entityType="text-group" />
                  {/each}
                </div>
              </div>
            {/if}

            {#if entitiesWithoutFolders.variables.length + entitiesWithoutFolders.automaticVariables.length > 0}
              <div class="entity-section">
                <div class="section-label">Variables</div>
                <div class="d-flex flex-wrap">
                  {#each sortEntities(entitiesWithoutFolders.variables) as entity (entity.id)}
                    <EntityButton {entity} onclick={variableEdit} entityType="variable" />
                  {/each}
                  {#each entitiesWithoutFolders.automaticVariables as entity (entity.id)}
                    <EntityButton {entity} onclick={automaticVariableEdit} entityType="automatic-variable" title="automatic variable" />
                  {/each}
                </div>
              </div>
            {/if}
          </div>
        {/if}
      </div>
    {/if}
  {/if}
</div>
