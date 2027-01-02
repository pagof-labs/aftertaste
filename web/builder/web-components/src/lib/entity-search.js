// The search of the map and of the folders: the entities by their names and texts
import { consequenceTypes } from "../../../../../aftertaste/brew/engine/adb/consequence-types.js";
import { INITIAL_STATUS } from "../../../../../aftertaste/brew/engine/adb/inheritance.js";
import { conditionTypes } from "../../../../../aftertaste/brew/engine/adb/rule-types.js";
import { getContainersAround, getHiddenLocationIds } from "../../../../../aftertaste/brew/engine/adb/containers.js";

/** Without the case and the accents. Only the Latin ones: the Japanese voicing marks make other letters */
const fold = (text) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase();

const clean = (text) => fold(text).replace(/\s+/g, " ").trim();

const getWords = (query) => clean(query).split(" ").filter(Boolean);

/** Whether there is nothing to search */
export const isEmptyQuery = (query) => getWords(query).length === 0;

/**
 * The verbs and the texts of the consequences and of the possibilities, and the names of the variables which the
 * consequences change, receive or have in their conditions, with the status which has them
 * @param {(type: string) => Object[] | undefined} getRows - Returns the rows of a type of entity
 * @returns {{ kind: string, statusId: number, text: string }[]}
 */
export function getStatusTexts(getRows) {
  const wordTexts = new Map((getRows("word") ?? []).map(({ id, text }) => [id, text]));
  const variableNames = new Map((getRows("variable") ?? []).map(({ id, name }) => [id, name]));

  // also the automatic ones
  const getConditionVariables = ({ conditions }) =>
    (conditions ?? [])
      .flatMap((condition) => conditionTypes[condition.type].describe(condition))
      .map(({ type, id, name }) => (type === "variable" ? variableNames.get(id) : type === "automatic" ? name : null));

  const collect = (type, kind, statusColumn, ...fields) =>
    (getRows(type) ?? [])
      .filter(({ negated }) => !negated)
      .flatMap((row) =>
        [
          wordTexts.get(row.ActionId),
          ...fields.map((field) => row[field]),
          variableNames.get(row.VariableId),
          variableNames.get(row.GivenVariableId),
          ...getConditionVariables(row),
        ]
          .filter(Boolean)
          .map((text) => ({ kind, statusId: row[statusColumn], text })),
      );

  return [
    ...["location", "character", "thing"].flatMap((kind) =>
      collect(`${kind}-status-possibility`, kind, "StatusId", "feedback"),
    ),
    ...consequenceTypes.flatMap(({ type, owner, ownerColumn }) =>
      collect(type, owner, ownerColumn, "afterText", "arrivalText", "otherwiseText"),
    ),
  ];
}

/**
 * The entities with all the words of the query in the same field. Those which have them in the name are the first
 * @param {string} query
 * @param {Object} rows - The rows of dataMap, and the result of getStatusTexts. The types without rows are not searched
 * @param {{ withInventories?: boolean }} options
 * @returns {{ type: string, entity: Object }[]}
 */
export function searchEntities(
  query,
  {
    locations = [],
    things = [],
    characters = [],
    words: wordRows = [],
    textGroups = [],
    variables = [],
    automaticVariables = [],
    locationStatuses = [],
    thingStatuses = [],
    characterStatuses = [],
    statusTexts = [],
    texts = [],
  },
  { withInventories = false } = {},
) {
  const words = getWords(query);
  if (words.length === 0) return [];

  const hasWords = (text) => {
    const cleaned = clean(text ?? "");
    return words.every((word) => cleaned.includes(word));
  };

  const statusesWithText = new Set(
    statusTexts.filter(({ text }) => hasWords(text)).map(({ kind, statusId }) => `${kind} ${statusId}`),
  );

  const isInTexts = (type, entity, statuses, fields) =>
    hasWords(entity.builder_notes) ||
    statuses.some(
      (status) =>
        // all the entities have the initial status
        (status.label !== INITIAL_STATUS && hasWords(status.label)) ||
        fields.some((field) => hasWords(status[field])) ||
        statusesWithText.has(`${type} ${status.id}`),
    );

  const search = (type, entities, statuses, ownerColumn, fields) => {
    const statusesByOwner = Map.groupBy(statuses, (status) => status[ownerColumn]);
    return entities.flatMap((entity) => {
      const name = (type === "word" ? entity.text : entity.name) ?? "";
      const cleanedName = clean(name);
      if (words.every((word) => cleanedName.includes(word))) {
        return [{ type, entity, name, rank: cleanedName.startsWith(words.join(" ")) ? 0 : 1 }];
      }
      const isFound = isInTexts(type, entity, statusesByOwner.get(entity.id) ?? [], fields);
      return isFound ? [{ type, entity, name, rank: 2 }] : [];
    });
  };

  const variableTexts = [...variables, ...automaticVariables].flatMap(({ id, words, ...texts }) =>
    [
      ...(words ?? []).map(({ text }) => text),
      texts.inventoryText,
      texts.increaseText,
      texts.decreaseText,
      texts.itemName,
      texts.itemSingular,
      texts.oneText,
    ].map((text) => ({ VariableId: id, text })),
  );
  const hiddenIds = getHiddenLocationIds(characters, things);
  const searchedLocations = withInventories ? locations : locations.filter(({ id }) => !hiddenIds.has(id));
  return [
    ...search("location", searchedLocations, locationStatuses, "LocationId", ["description", "darkDescription"]),
    ...search("character", characters, characterStatuses, "CharacterId", ["brief", "presence", "reference", "description"]),
    ...search("thing", things, thingStatuses, "ThingId", ["description"]),
    ...search("word", wordRows, [], "", []),
    ...search("text-group", textGroups, texts, "TextGroupId", ["text"]),
    ...search("variable", variables, variableTexts, "VariableId", ["text"]),
    ...search("automatic-variable", automaticVariables, variableTexts, "VariableId", ["text"]),
  ]
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
    .map(({ type, entity }) => ({ type, entity }));
}

/**
 * The id, as a string, of the location where an entity is, or null. What is in a thing is where the thing is, and what is
 * in an inventory is where its owner is
 */
export function getSearchLocationId(type, entity, { characters, things }) {
  if (type === "location") return String(entity.id);
  const id = (getContainersAround(entity.LocationId, things).at(-1) ?? entity).LocationId;
  const owner = id && characters.find(({ InventoryId }) => InventoryId === id);
  const locationId = owner ? owner.LocationId : id;
  return locationId ? String(locationId) : null;
}
