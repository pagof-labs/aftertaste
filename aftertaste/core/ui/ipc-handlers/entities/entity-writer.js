const { getEntityRepo } = require("../../../../brew/engine/adb/aftertaste-adb");
const { getContainersAround } = require("../../../../brew/engine/adb/containers");
const { Character } = require("../../../../brew/engine/adb/entities/character");
const { normalizePath } = require("../../../../brew/engine/adb/entities/entity-folder");
const { Location } = require("../../../../brew/engine/adb/entities/location");
const { Thing } = require("../../../../brew/engine/adb/entities/thing");
const { mapReferences } = require("../../../../brew/engine/adb/rule-types");
const { LocationStatus } = require("../../../../brew/engine/adb/entities/location-status");
const story = require("../../../../brew/engine/game/story");
const {
  AUTOMATIC_WITH_WORDS,
  getWordsError,
  normalizeAutomaticWords,
} = require("../../../../brew/engine/utils/variable-words");
const { isChanceMaxValid } = require("../../../../brew/engine/utils/random-numbers");
const { getStatusImageName } = require("../../../../brew/engine/utils/image-names");
const { changeImages } = require("../../story-zip");
const { runChange } = require("../history");
const { setDirection } = require("./directions");
const { checkNoConditionOn, entityTypes } = require("./entity-types");
const { moveLocations, moveToLayer, updateLocationPositions } = require("./location-positions");

/** What the operations did to all the entities, for the page */
class Changes {
  constructor() {
    this._changed = new Map();
    this._deleted = new Map();
  }

  change(type, row) {
    if (!this._changed.has(type)) this._changed.set(type, new Set());
    this._changed.get(type).add(row);
  }

  delete(type, row) {
    this._changed.get(type)?.delete(row);
    if (!this._deleted.has(type)) this._deleted.set(type, new Map());
    this._deleted.get(type).set(row.id, row);
  }

  hasDeleted(type, id) {
    return this._deleted.get(type)?.has(id) ?? false;
  }

  getDeleted(type) {
    return [...(this._deleted.get(type)?.values() ?? [])];
  }

  toResponse() {
    return {
      changed: [...this._changed].map(([type, rows]) => ({ type, rows: [...rows].map((row) => ({ ...row })) })),
      deleted: [...this._deleted].map(([type, ids]) => ({ type, ids: [...ids.keys()] })),
    };
  }
}

function getDefinition(type) {
  if (!Object.hasOwn(entityTypes, type)) throw new Error(`unknown entity type "${type}"`);
  return entityTypes[type];
}

function findRow(type, id) {
  const row = getEntityRepo(type).findById(id);
  if (!row) throw new Error(`${type} ${id} not found`);
  return row;
}

const isEmpty = (value) => value === undefined || value === null || value === "";

/** The values to write. A new row gets the defaults of what is missing, an existing one keeps what it has */
function resolveValues({ fields = {}, relations = [] }, data, row) {
  const values = {};
  for (const [field, defaultValue] of Object.entries(fields)) {
    if (row && data[field] === undefined) continue;
    values[field] = isEmpty(data[field]) ? defaultValue : data[field];
  }
  for (const { name, type, required } of relations) {
    const column = `${name}Id`;
    const id = data[column];
    if (row && id === undefined) continue;
    if (!id) {
      if (required) throw new Error(`missing ${column}`);
      values[column] = null;
    } else if (!row || id != row[column]) {
      // an id which does not change is not checked: a wrong one in an old story must not prevent other changes
      values[column] = findRow(type, id).id;
    }
  }
  return values;
}

/** What the hooks of the entity types can do to other entities */
const createContext = (changes) => ({
  save: (type, data) => writeRow(type, data, changes),
  remove: (type, matches) => {
    for (const row of getEntityRepo(type).findAllByPredicate(matches)) destroyRow(type, row, changes);
  },
  changed: (type, row) => changes.change(type, row),
});

function writeRow(type, data, changes) {
  const definition = getDefinition(type);
  if (!data) throw new Error("missing data");

  // Everything that can fail comes before the first change, so that a failure does not leave a partial save
  let row = data.id ? findRow(type, data.id) : null;
  if (definition.beforeSave) data = definition.beforeSave(data, row);
  row ??= definition.findExisting?.(data) ?? null;
  const values = resolveValues(definition, data, row);

  const before = row ? { ...row } : null;
  row ??= getEntityRepo(type).create({ ...values });
  // also for a new row, because create() ignores the relations which are not declared as columns
  row.update(values);
  changes.change(type, row);
  definition.afterSave?.({ ...createContext(changes), row, before, data });
  return row;
}

function destroyRow(type, row, changes) {
  row.destroy();
  changes.delete(type, row);
  getDefinition(type).afterDelete?.({ ...createContext(changes), row });
}

/** Deletes an entity chosen by the user. It may have been deleted already, together with an entity it referred to */
function deleteRow(type, id, changes) {
  if (changes.hasDeleted(type, id)) return;
  const row = findRow(type, id);
  getDefinition(type).beforeDelete?.(row);
  destroyRow(type, row, changes);
}

/** Deletes a folder with its subfolders and all their entities */
function deleteFolder(path, changes) {
  const root = normalizePath(path);
  if (!root) throw new Error("missing path");
  const isInside = (other) => `${normalizePath(other)}/`.startsWith(`${root}/`);
  const findInside = (type) => getEntityRepo(type).findAllByPredicate(({ folder }) => isInside(folder));

  // the contents before their container, which must be empty: if some are in another folder, nothing is deleted
  const getDepth = ({ LocationId }) => getContainersAround(LocationId, Thing.findAll()).length;
  const things = findInside("thing").map((thing) => ({ id: thing.id, depth: getDepth(thing) }));
  for (const { id } of things.sort((a, b) => b.depth - a.depth)) deleteRow("thing", id, changes);
  // the locations go last: the words of the things depend on them, and the hidden ones are deleted with their owners
  for (const { id } of findInside("character")) deleteRow("character", id, changes);
  for (const { id } of findInside("location")) {
    const owner =
      Character.findByPredicate(({ InventoryId }) => InventoryId == id) ??
      Thing.findByPredicate(({ ContentsId }) => ContentsId == id);
    // the inventory of a character which is in another folder goes there, and so do the contents of a thing
    if (owner) writeRow("location", { id, folder: owner.folder }, changes);
    else deleteRow("location", id, changes);
  }
  const folders = getEntityRepo("entity-folder").findAllByPredicate((folder) => isInside(folder.path));
  for (const folder of folders) destroyRow("entity-folder", folder, changes);

  const statuses = Object.entries(story.folderExpansion);
  const kept = statuses.filter(([folderPath]) => !isInside(folderPath));
  if (kept.length < statuses.length) story.folderExpansion = Object.fromEntries(kept);
}

/** The ids given to the entities which the page created with a temporary id, a negative number */
class TemporaryIds {
  constructor() {
    this._ids = new Map();
  }

  add(type, temporaryId, id) {
    this._ids.set(`${type} ${temporaryId}`, id);
  }

  resolve(type, id) {
    if (!(id < 0)) return id;
    const resolved = this._ids.get(`${type} ${id}`);
    if (!resolved) throw new Error(`${type} ${id} was not saved`);
    return resolved;
  }

  /** The data of an entity, with the ids of its relations and of its conditions */
  resolveRelations(type, data) {
    const resolved = { ...data };
    for (const { name, type: relatedType } of getDefinition(type).relations ?? []) {
      const column = `${name}Id`;
      if (column in resolved) resolved[column] = this.resolve(relatedType, resolved[column]);
    }
    if (Array.isArray(resolved.conditions)) {
      resolved.conditions = mapReferences(resolved.conditions, (relatedType, id) => this.resolve(relatedType, id));
    }
    return resolved;
  }
}

/** What each operation does. `images` collects the changed images: { statusId, dataUrl } */
const ACTIONS = {
  save({ type, data }, { changes, temporaryIds }) {
    if (!data) throw new Error("missing data");
    const isTemporary = data.id < 0;
    const resolved = temporaryIds.resolveRelations(type, data);
    const { id } = writeRow(type, isTemporary ? { ...resolved, id: null } : resolved, changes);
    if (isTemporary) temporaryIds.add(type, data.id, id);
    return id;
  },
  delete({ type, id }, { changes }) {
    if (!getDefinition(type).deletable) throw new Error(`entities of type "${type}" cannot be deleted`);
    deleteRow(type, id, changes);
  },
  "delete-folder"({ path }, { changes }) {
    deleteFolder(path, changes);
  },
  "set-direction"(operation, { changes, temporaryIds }) {
    const statusId = temporaryIds.resolve("location-status", operation.statusId);
    findRow("location-status", statusId);
    const locationId = temporaryIds.resolve("location", operation.locationId);
    setDirection({ ...operation, statusId, locationId }, createContext(changes));
  },
  "set-image"({ statusId, dataUrl }, { images, temporaryIds }) {
    images.push({ statusId: temporaryIds.resolve("location-status", statusId), dataUrl });
  },
  "set-folder-expansion"({ statuses }) {
    const merged = Object.entries({ ...story.folderExpansion, ...statuses }).filter(([, status]) => status !== null);
    if (merged.some(([, status]) => typeof status !== "boolean")) throw new Error("wrong status of a folder");
    story.folderExpansion = Object.fromEntries(merged);
  },
  "set-automatic-words"({ name, words }) {
    if (!AUTOMATIC_WITH_WORDS.includes(name)) throw new Error(`"${name}" cannot have words`);
    const error = getWordsError(words);
    if (error) throw new Error(error);
    story.automaticWords = normalizeAutomaticWords({ ...story.automaticWords, [name]: words });
  },
  "set-chance-max"({ max }) {
    if (!isChanceMaxValid(max)) throw new Error("The maximum of chance must be a whole number, at least 2");
    story.chanceMax = max;
  },
  "set-location-positions"({ positions }) {
    moveLocations(positions);
  },
  "move-location-to-layer"({ id, layers }) {
    moveToLayer(id, layers);
  },
};

const getImageName = ({ LocationId, label }) => getStatusImageName(Location.findById(LocationId)?.name, label);

/** The names of the images of all the location statuses, whether they exist or not: Map(status id => name) */
const getImageNames = () => new Map(LocationStatus.findAll().map((status) => [status.id, getImageName(status)]));

/** Images are named after the location and the status: when these are renamed, the images are renamed too */
function getImageMoves(oldNames, newNames) {
  const moves = [];
  const keep = new Set();
  for (const [statusId, to] of newNames) {
    const from = oldNames.get(statusId);
    if (from === to) keep.add(to);
    else if (from && to) moves.push({ from, to });
  }
  return { moves, keep };
}

/** What the operations change, for the messages of undo and redo. To be called before them, when what they delete exists */
function describe(operations) {
  const isExpansion = ({ action }) => action === "set-folder-expansion";
  const { action, type, id, data, path, statusId, positions, name: variableName } = operations.find((item) => !isExpansion(item)) ?? {};
  const describeRow = (rowType, rowId, others) => {
    const { name, text, path: folder } = { ...(rowId > 0 ? getEntityRepo(rowType)?.findById(rowId) : null), ...others };
    const label = name || (text ?? folder?.split("/").at(-1) ?? "");
    return `${rowType === "entity-folder" ? "folder" : rowType.replace(/-/g, " ")} ${label}`.trim();
  };
  switch (action) {
    case "save":
      return describeRow(String(type), data?.id, data);
    case "delete":
      return describeRow(String(type), id);
    case "delete-folder":
      return `folder ${String(path).split("/").at(-1)}`;
    case "set-direction":
      return `exit of ${describeRow("location", LocationStatus.findById(statusId)?.LocationId)}`;
    case "set-automatic-words":
      return `variable ${variableName}`;
    case "set-chance-max":
      return "variable chance";
    case "move-location-to-layer":
      return `layer of ${describeRow("location", id)}`;
    case "set-location-positions": {
      const ids = Object.keys(positions ?? {});
      return ids.length === 1 ? `position of ${describeRow("location", ids[0])}` : `position of ${ids.length} locations`;
    }
    default:
      return "story";
  }
}

/**
 * Runs all the operations of a click of the user. If one of them fails, nothing is changed.
 *
 * - `{ action: "save", type, data }`: creates an entity, or updates it if the data have an id. An id which is negative
 *   is temporary: the entity is created, and the following operations can refer to it with the same id
 * - `{ action: "delete", type, id }`: deletes an entity and those which cannot exist without it
 * - `{ action: "delete-folder", path }`: deletes a folder with its subfolders and all their entities
 * - `{ action: "set-direction", statusId, directionId, locationId, verbId, negated, feedback, withReverse }`: see
 *   directions.js. The ids of the status and of the location can be temporary
 * - `{ action: "set-image", statusId, dataUrl }`: changes the image of a location status, or deletes it if it is null
 * - `{ action: "set-folder-expansion", statuses }`: changes which folders are expanded in the builder: { [path]: true,
 *   false or null }. Null forgets the status of a folder, and those which are missing do not change
 * - `{ action: "set-automatic-words", name, words }`: changes the words of an automatic variable, or deletes them if they are
 *   null. See variable-words.js
 * - `{ action: "set-chance-max", max }`: changes the maximum of the automatic variable `chance`
 * - `{ action: "set-location-positions", positions }`: moves some locations on the map: { [id]: { x, y } }
 * - `{ action: "move-location-to-layer", id, layers }`: moves a location to a layer above on the map, or below if `layers`
 *   is negative, in the nearest free place
 *
 * The new locations get their position on the map at the end, when their directions are known.
 *
 * @param {Object[]} operations
 * @returns {Promise<{ changed: Array<{type: string, rows: Object[]}>, deleted: Array<{type: string, ids: number[]}>, savedIds: Array<number|undefined>, story?: Object }>}
 *   All the entities which were changed and deleted, the id of the entity saved by each operation, and the story if it
 *   was changed too
 */
function saveChanges(operations) {
  // the folders are expanded only to look at them
  const isStep = operations.some(({ action }) => action !== "set-folder-expansion");
  return runChange(describe(operations), () => runOperations(operations), isStep);
}

async function runOperations(operations) {
  const { mainCharacterName, folderExpansion, locationPositions, statusLine, automaticWords, chanceMax } = story;
  const context = { changes: new Changes(), temporaryIds: new TemporaryIds(), images: [] };
  const oldNames = getImageNames();
  const savedIds = operations.map((operation) => {
    if (!Object.hasOwn(ACTIONS, operation.action)) throw new Error(`unknown action "${operation.action}"`);
    return ACTIONS[operation.action](operation, context);
  });

  // the statuses are the last ones: the message is about their owner, if it is deleted too
  for (const type of ["thing", "character", "location", "thing-status", "character-status", "location-status"]) {
    for (const row of context.changes.getDeleted(type)) checkNoConditionOn(type, row);
  }

  updateLocationPositions();

  const images = context.images.map(({ statusId, dataUrl }) => {
    const name = getImageName(findRow("location-status", statusId));
    if (!name) throw new Error("a status without a label cannot have an image");
    return { name, dataUrl };
  });
  const newNames = getImageNames();
  const usedNames = new Set(newNames.values());
  for (const [statusId, name] of oldNames) {
    if (name && !newNames.has(statusId) && !usedNames.has(name)) images.push({ name, dataUrl: null });
  }
  // the last one, because it is the slowest: what fails before does not wait for it
  await changeImages({ ...getImageMoves(oldNames, newNames), images });

  const response = { ...context.changes.toResponse(), savedIds };
  const isStoryChanged =
    story.mainCharacterName !== mainCharacterName ||
    story.folderExpansion !== folderExpansion ||
    story.locationPositions !== locationPositions ||
    story.statusLine !== statusLine ||
    story.automaticWords !== automaticWords ||
    story.chanceMax !== chanceMax;
  return isStoryChanged ? { ...response, story: story.getInfo() } : response;
}

exports.saveChanges = saveChanges;
