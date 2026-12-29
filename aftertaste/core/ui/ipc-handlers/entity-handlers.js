const { getEntityRepo } = require("../../../brew/engine/adb/aftertaste-adb");
const { entityTypes } = require("./entities/entity-types");
const { saveChanges } = require("./entities/entity-writer");
const { onStory } = require("./story-queue");

const fetchEntities = (type) => getEntityRepo(type).findAll();

/** The rows of all the types which the builder can save: { [type]: rows } */
const fetchAllEntities = () => Object.fromEntries(Object.keys(entityTypes).map((type) => [type, fetchEntities(type)]));

function registerEntityHandlers() {
  // from builder view
  onStory("fetch-entities", fetchEntities);

  // from builder view
  onStory("save-changes", saveChanges);
}

exports.fetchAllEntities = fetchAllEntities;
exports.registerEntityHandlers = registerEntityHandlers;
