const { DataTypes } = require("../../../../adb/adb");
const { ADBEntityDefinition } = require("../../../../adb/adb-entity-definition");

class EntityFolderDefinition extends ADBEntityDefinition {
  tableName() {
    return "EntityFolder";
  }

  definition() {
    let columns = super.definition();

    columns.path = DataTypes.TEXT;

    return columns;
  }
}

// Define entity
const EntityFolder = new EntityFolderDefinition().createTable();

// Add helper method to find by path. Old stories may have the same path twice
EntityFolder.findByPath = (path) => {
  return EntityFolder.findAllByField("path", path)[0] ?? null;
};

/** Removes leading, trailing and repeated slashes */
const normalizePath = (path) => (path ?? "").trim().replace(/^\/+|\/+$/g, "").replace(/\/+/g, "/");

// Add helper method to find or create by path
EntityFolder.findOrCreateByPath = (path) => {
  const normalizedPath = normalizePath(path);

  if (normalizedPath === "") {
    return null;
  }

  // Check if EntityFolder with this path already exists
  const existing = EntityFolder.findByPath(normalizedPath);
  if (existing) {
    return existing;
  }

  // Create new EntityFolder
  return EntityFolder.create({
    path: normalizedPath
  });
};

exports.EntityFolder = EntityFolder;
exports.normalizePath = normalizePath;

