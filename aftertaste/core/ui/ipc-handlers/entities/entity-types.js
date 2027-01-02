/**
 * Table of the entity types which the builder can save, read by entity-writer.js. For each type:
 *
 * - `fields`: the fields with their default values, used also instead of an empty string
 * - `relations`: relation `name` has the `${name}Id` field, which refers to an entity of `type`
 *   `isChecked` if the deletion of that entity is refused in another way, instead of changing the relation
 * - `deletable`: whether the builder can delete it
 * - `beforeSave(data, row)`: checks the data and returns them, possibly normalized. `row` is null for a new entity.
 *   It throws if the data are wrong, and must not change anything
 * - `findExisting(data)`: the row to use instead of creating a new one
 * - `afterSave({ row, before, data, save, remove, changed })`: changes the entities which depend on the saved one.
 *   `before` has the previous values, or is null for a new entity
 * - `beforeDelete(row)`: throws if the user cannot delete the row, and must not change anything. It is not called for what
 *   is deleted together with another entity
 * - `afterDelete({ row, save, remove, changed })`: deletes or changes the entities which refer to the deleted one
 *
 * In the hooks change the other entities with `save(type, data)` and `remove(type, predicate)`, which tell the page
 * about them. After changing a row in any other way call `changed(type, row)`.
 */
const { getEntityRepo } = require("../../../../brew/engine/adb/aftertaste-adb");
const { findAmountsIn, getMainInventoryId } = require("../../../../brew/engine/adb/amounts");
const { AMOUNT_WORDS, CONTAINER_WORDS, SCORE_WORDS, TIME_WORDS } = require("../../../../brew/engine/archiving/loader/engine-words");
const reservedWords = require("../../../../brew/engine/archiving/loader/reserved-words");
const { CONTAINERS, isAccess, isInside } = require("../../../../brew/engine/adb/containers");
const { INITIAL_STATUS, isInitial } = require("../../../../brew/engine/adb/inheritance");
const { checkMoment, consequenceTypes } = require("../../../../brew/engine/adb/consequence-types");
const { checkMovement, movesWithin, normalizeWithin } = require("../../../../brew/engine/adb/movement");
const { changesAmountIn, checkRules, conditionTypes, hasConditionOn, usesVariable } = require("../../../../brew/engine/adb/rule-types");
const { Character } = require("../../../../brew/engine/adb/entities/character");
const { EntityFolder, normalizePath } = require("../../../../brew/engine/adb/entities/entity-folder");
const { Location } = require("../../../../brew/engine/adb/entities/location");
const { Text } = require("../../../../brew/engine/adb/entities/text");
const { Thing } = require("../../../../brew/engine/adb/entities/thing");
const { Variable } = require("../../../../brew/engine/adb/entities/variable");
const { canHaveFeedback } = require("../../../../brew/engine/adb/exits");
const { KIND_FLAGS, getKinds, hasKind } = require("../../../../brew/engine/adb/word-kinds");
const { normalizeArticle } = require("../../../../brew/engine/utils/articles");
const { isSameName, normalizeName } = require("../../../../brew/engine/utils/entity-names");
const { mapStatusLine } = require("../../../../brew/engine/utils/status-line");
const {
  isAutomaticVariable,
  isSameVariable,
  isScoreVariable,
  isVariableName,
  renamePlaceholders,
} = require("../../../../brew/engine/utils/variable-names");
const { getWordsError, normalizeWords } = require("../../../../brew/engine/utils/variable-words");
const { Word, WordType } = require("../../../../brew/engine/adb/entities/word");
const story = require("../../../../brew/engine/game/story");

// things, locations and characters ///////////////////////////////////////////////////////////////

const OWNER_COLUMNS = { thing: "ThingId", location: "LocationId", character: "CharacterId" };

/**
 * A beforeSave for the name, which is what the player types and identifies the entity in the saved games. A name which does
 * not change is left as it is
 */
function checkName(kind, data, row) {
  if (row && (data.name === undefined || data.name === row.name)) return data;
  const name = normalizeName(data.name);
  if (!name) throw new Error("missing name");
  const isTaken = getEntityRepo(kind)
    .findAll()
    .some((other) => other.id !== row?.id && other.name && isSameName(other.name, name));
  if (isTaken) throw new Error(`a ${kind} named "${name}" already exists`);
  return { ...data, name };
}

/** Whether a thing, location or character has this name. For a variable, it is the one of what can be taken */
const isNameOfEntity = (kind, text) =>
  getEntityRepo(kind)
    .findAll()
    .some(({ name, itemName }) => (kind === "variable" ? itemName : name) === text);

/** Whether a word names nothing else */
const isOnlyOfKind = (word, kind) => getKinds(word).every((other) => other === kind);

/** Makes a word the name of an entity, and creates it if there is none. A synonym with the same text stays as it is */
function addNameWord(kind, text, { save }) {
  const word = Word.findAllByWhere({ text, type: WordType.name }).find(
    ({ id, CanonicalId, reserved }) => id === CanonicalId && !reserved,
  );
  const flags = { [KIND_FLAGS[kind]]: true, protected: true };
  if (!word) return save("word", { text, type: WordType.name, ...flags });
  return hasKind(word, kind) ? word : save("word", { id: word.id, ...flags });
}

/** The words which have another one as canonical, and can name the same kind of entity */
const findSynonyms = (word, kind) =>
  Word.findAll().filter((other) => other.CanonicalId === word.id && other.id !== word.id && hasKind(other, kind));

/** A word does not name an entity of this kind any more. It is deleted if it names nothing else */
function dropKind(word, kind, { save, remove }) {
  if (isOnlyOfKind(word, kind) && !word.reserved) remove("word", ({ id }) => id === word.id);
  else save("word", { id: word.id, [KIND_FLAGS[kind]]: false });
}

/** To be called after an entity was deleted: its word goes with its synonyms, unless they are the names of others */
function removeNameWord(kind, text, context) {
  const word = Word.findNameWord(text, kind);
  if (!word || isNameOfEntity(kind, text)) return;
  // the synonyms first, because without a canonical word they would become canonical
  for (const synonym of findSynonyms(word, kind)) {
    if (!isNameOfEntity(kind, synonym.text)) dropKind(synonym, kind, context);
  }
  dropKind(word, kind, context);
}

/** To be called after an entity was renamed. Its synonyms follow it, also if other entities had the same word */
function renameNameWord(kind, oldText, newText, context) {
  const word = Word.findNameWord(oldText, kind);
  if (!word) return addNameWord(kind, newText, context);
  const others = Word.findAllByWhere({ text: newText, type: WordType.name });
  // the new name was already a synonym
  if (others.some((other) => hasKind(other, kind) && other.CanonicalId === word.CanonicalId)) return;
  const isShared = !isOnlyOfKind(word, kind) || isNameOfEntity(kind, oldText);
  if (!isShared && !others.some(({ id, CanonicalId }) => id === CanonicalId)) {
    context.save("word", { id: word.id, text: newText });
    return;
  }
  const newWord = addNameWord(kind, newText, context);
  if (isNameOfEntity(kind, oldText)) return;
  for (const synonym of findSynonyms(word, kind)) {
    if (isOnlyOfKind(synonym, kind)) {
      context.save("word", { id: synonym.id, CanonicalId: newWord.id });
    } else {
      dropKind(synonym, kind, context);
      const { text, protected: isProtected } = synonym;
      const flags = { [KIND_FLAGS[kind]]: true, protected: isProtected };
      context.save("word", { text, type: WordType.name, CanonicalId: newWord.id, ...flags });
    }
  }
  dropKind(word, kind, context);
}

/** Deletes the entities which cannot exist without a deleted one, and clears the optional relations of the others */
function removeReferences(type, { row: { id }, save, remove }) {
  for (const [otherType, { relations = [] }] of Object.entries(entityTypes)) {
    for (const relation of relations.filter((r) => r.type === type && !r.isChecked)) {
      const column = `${relation.name}Id`;
      const refers = (other) => other[column] == id;
      if (relation.required) {
        remove(otherType, refers);
      } else {
        const others = getEntityRepo(otherType).findAllByPredicate(refers);
        for (const other of others) save(otherType, { id: other.id, [column]: null });
      }
    }
  }
}

function addInitialStatus(kind, { row, save }) {
  row.setStatus(save(`${kind}-status`, { label: INITIAL_STATUS, [OWNER_COLUMNS[kind]]: row.id }));
}

function addFolder({ row, changed }) {
  const folder = EntityFolder.findOrCreateByPath(row.folder);
  if (folder) changed("entity-folder", folder);
}

/** Throws if a container has something inside, and says what */
function checkEmpty({ name, ContentsId }) {
  const contents = ContentsId ? [...Thing.findAllByField("LocationId", ContentsId), ...findAmountsIn(ContentsId)] : [];
  const names = contents.map((other) => `"${other.name}"`);
  if (names.length > 0) throw new Error(`"${name}" is not empty: it contains ${names.join(", ")}`);
}

/** The checks of a thing about the containers. `data` have the final name, if it changes */
function checkContainer(data, row) {
  const container = (data.container === undefined ? row?.container : data.container) || null;
  if (container && !CONTAINERS.includes(container)) throw new Error(`wrong container "${container}"`);
  if (!container) {
    if (row) checkEmpty(row);
    return;
  }
  const name = Thing.contents(data.name ?? row?.name);
  const isTaken = Location.findAll().some((other) => other.id !== row?.ContentsId && isSameName(other.name, name));
  if (isTaken) throw new Error(`the contents need the name "${name}", but there is a location with this name`);
  if (row && data.LocationId && isInside(Number(data.LocationId), row, Thing.findAll())) {
    throw new Error(`"${row.name}" cannot be inside itself`);
  }
}

/** Adds the built-in words which a story of an older version does not have. A word of the author with the same text stays as it is */
function addReservedWords(texts, { changed }) {
  const ids = new Set(Word.findAll().map(({ id }) => id));
  reservedWords.loadOnly(texts);
  for (const word of Word.findAll()) if (!ids.has(word.id)) changed("word", word);
}

const thing = {
  fields: {
    name: null,
    folder: null,
    visible: false,
    takeable: false,
    droppable: false,
    plural: false,
    // what comes before the name in the lists, or null if it is automatic
    article: null,
    noArticle: false,
    // the location with the contents follows it: ContentsId cannot be saved
    container: null,
    builder_notes: null,
  },
  relations: [
    { name: "Location", type: "location" },
    { name: "Status", type: "thing-status" },
  ],
  beforeSave(data, row) {
    data = checkName("thing", data, row);
    checkContainer(data, row);
    return data.article ? { ...data, article: normalizeArticle(data.article) } : data;
  },
  afterSave(context) {
    const { row, before, remove, changed } = context;
    addFolder(context);
    if (!before) {
      addInitialStatus("thing", context);
      addNameWord("thing", row.name, context);
    } else if (before.name !== row.name) {
      renameNameWord("thing", before.name, row.name, context);
    }
    if (row.container) {
      if (!before?.container) addReservedWords(CONTAINER_WORDS, context);
      row.setContentsLocation();
      changed("location", row.getContents());
    } else if (row.ContentsId) {
      const { ContentsId } = row;
      row.setContents(null);
      remove("location", ({ id }) => id === ContentsId);
    }
  },
  deletable: true,
  beforeDelete: checkEmpty,
  afterDelete(context) {
    const { row, remove } = context;
    removeReferences("thing", context);
    remove("location", ({ id }) => id === row.ContentsId);
    removeNameWord("thing", context.row.name, context);
  },
};

const location = {
  fields: { name: null, folder: null, protected: false, builder_notes: null },
  relations: [{ name: "Status", type: "location-status" }],
  // the names of the images contain it too
  beforeSave: (data, row) => checkName("location", data, row),
  afterSave(context) {
    const { row, before } = context;
    addFolder(context);
    if (!before) {
      addInitialStatus("location", context);
      addNameWord("location", row.name, context);
    } else if (before.name !== row.name) {
      renameNameWord("location", before.name, row.name, context);
    }
  },
  deletable: true,
  beforeDelete({ id, name }) {
    const owner = Character.findAll().find((character) => character.InventoryId == id);
    if (owner) throw new Error(`"${name}" is the inventory of "${owner.name}"`);
    const container = Thing.findByPredicate(({ ContentsId }) => ContentsId == id);
    if (container) throw new Error(`"${name}" is where the contents of "${container.name}" are`);
    if (story.getMainCharacter()?.LocationId == id) throw new Error(`the main character is in "${name}"`);
  },
  afterDelete(context) {
    const { row, save, remove } = context;
    for (const { id, amounts } of Variable.findAll().filter((other) => other.amounts?.[row.id])) {
      const { [row.id]: _, ...others } = amounts;
      save("variable", { id, amounts: others });
    }
    remove("location-x-location", (direction) => direction.ToLocationId == row.id);
    removeReferences("location", context);
    removeNameWord("location", row.name, context);
  },
};

const character = {
  fields: { name: null, folder: null, visible: false, builder_notes: null },
  relations: [
    { name: "Location", type: "location" },
    { name: "Inventory", type: "location" },
    { name: "Status", type: "character-status" },
  ],
  beforeSave(data, row) {
    data = checkName("character", data, row);
    if (data.LocationId && Thing.findByPredicate(({ ContentsId }) => ContentsId == data.LocationId)) {
      throw new Error("a character cannot be inside a thing");
    }
    if (data.name !== undefined && data.name !== row?.name) {
      const name = Character.inventory(data.name);
      const isTaken = Location.findAll().some((other) => other.id !== row?.InventoryId && isSameName(other.name, name));
      if (isTaken) throw new Error(`the inventory needs the name "${name}", but there is a location with this name`);
    }
    return data;
  },
  afterSave(context) {
    const { row, before, changed } = context;
    addFolder(context);
    if (!before) {
      addInitialStatus("character", context);
      addNameWord("character", row.name, context);
    } else if (before.name !== row.name) {
      // the story refers to its main character by name
      if (story.mainCharacterName === before.name) story.mainCharacterName = row.name;
      row.getInventory()?.update({ name: Character.inventory(row.name) });
      renameNameWord("character", before.name, row.name, context);
    }
    // creates the inventory if it is missing, and gives it the folder of the character
    row.setInventoryLocation();
    changed("location", row.getInventory());
  },
  deletable: true,
  beforeDelete({ name }) {
    if (name === story.mainCharacterName) throw new Error(`"${name}" is the main character`);
  },
  afterDelete(context) {
    const { row, remove } = context;
    removeReferences("character", context);
    remove("location", (inventory) => inventory.id == row.InventoryId);
    removeNameWord("character", row.name, context);
  },
};

// statuses ///////////////////////////////////////////////////////////////////////////////////////

const PAGES = [
  { name: "Transition", type: "text-group" },
  { name: "Finale", type: "text-group" },
];

/** The columns of a consequence which refer to a status of this kind */
const getStatusColumns = ({ owner, ownerColumn, supplement, target }, kind) => [
  ...(owner === kind ? [ownerColumn] : []),
  ...(supplement === kind ? ["SupplementStatusId"] : []),
  ...(target === kind ? ["BeforeStatusId", "AfterStatusId"] : []),
];

/** A beforeSave for what a status can negate. There is nothing to negate in the initial one, which does not inherit */
const checkNegated = (statusType, statusColumn) => (data, row) => {
  if (data.negated && isInitial(getEntityRepo(statusType).findById(data[statusColumn] ?? row?.[statusColumn]))) {
    throw new Error("the initial status does not inherit anything to negate");
  }
  return data;
};

function createStatusType(kind, texts, relations = []) {
  const ownerColumn = OWNER_COLUMNS[kind];
  return {
    fields: { label: "", ...Object.fromEntries(texts.map((text) => [text, ""])) },
    relations: [{ name: ownerColumn.replace(/Id$/, ""), type: kind, required: true }, ...relations],
    deletable: true,
    afterDelete({ row: { id, [ownerColumn]: ownerId }, remove, changed }) {
      remove(`${kind}-status-possibility`, (possibility) => possibility.StatusId == id);
      if (kind === "location") remove("location-x-location", (direction) => direction.FromStatusId == id);
      for (const consequenceType of consequenceTypes) {
        const columns = getStatusColumns(consequenceType, kind);
        if (columns.length > 0) remove(consequenceType.type, (row) => columns.some((column) => row[column] == id));
      }

      const owner = getEntityRepo(kind).findById(ownerId);
      if (owner?.StatusId == id) {
        const initial = getEntityRepo(`${kind}-status`).findByWhere({ [ownerColumn]: ownerId, label: INITIAL_STATUS });
        owner.setStatus(initial);
        changed(kind, owner);
      }
    },
  };
}

/** Only locations have images. The images are not entities: see the operation "set-image" */
const withNoImage = (type) => ({
  ...type,
  fields: { ...type.fields, noImage: false },
  beforeSave(data, row) {
    if (data.noImage && (data.label ?? row?.label) === INITIAL_STATUS) {
      throw new Error("the initial status does not inherit an image");
    }
    return data;
  },
});

/** What the player can do with the contents, if the thing is a container */
const withContents = (type) => ({
  ...type,
  fields: { ...type.fields, contents: null },
  beforeSave(data) {
    if (data.contents && !isAccess(data.contents)) throw new Error(`wrong contents "${data.contents}"`);
    return data;
  },
});

/** Whether a location is dark, or a thing or a character gives light. Null inherits: see light.js */
const withLight = (type, field) => ({
  ...type,
  fields: { ...type.fields, [field]: null },
  beforeSave(data, row) {
    if (![undefined, null, true, false].includes(data[field])) throw new Error(`wrong value of "${field}"`);
    return type.beforeSave?.(data, row) ?? data;
  },
});

const createPossibilityType = (kind) => ({
  fields: { possible: false, important: false, feedback: null, negated: false },
  beforeSave: checkNegated(`${kind}-status`, "StatusId"),
  relations: [
    { name: "Status", type: `${kind}-status`, required: true },
    { name: "Action", type: "word", required: true },
  ],
  deletable: true,
});

// consequences ///////////////////////////////////////////////////////////////////////////////////

/** A beforeSave for the conditions, and for the change of a variable. An empty list is the same as none */
const checkConsequence = (target) => (data, row) => {
  checkRules(target, { ...row, ...data });
  for (const condition of data.conditions ?? []) {
    for (const { name, type } of conditionTypes[condition.type].relations) {
      const id = condition[`${name}Id`];
      if (!getEntityRepo(type).findById(id)) throw new Error(`${type} ${id} not found`);
    }
    const { statusOf } = conditionTypes[condition.type];
    if (!statusOf) continue;
    const ownerColumn = OWNER_COLUMNS[statusOf];
    if (getEntityRepo(`${statusOf}-status`).findById(condition.StatusId)[ownerColumn] !== condition[ownerColumn]) {
      throw new Error(`${statusOf} ${condition[ownerColumn]} does not have the status ${condition.StatusId}`);
    }
  }
  return data.conditions?.length === 0 ? { ...data, conditions: null } : data;
};

/** What a consequence can do to its target: { fields, relations } */
function getEffects(target) {
  if (target === "variable") {
    return {
      fields: { operator: null, value: null },
      relations: [
        { name: "Variable", type: "variable", required: true },
        // where the amount changes, or null for the value. Without the location it would mean something else, so a location
        // which is used cannot be deleted: see checkNoConditionOn
        { name: "Location", type: "location", isChecked: true },
      ],
    };
  }
  const isOnLocation = target === "location";
  return {
    fields: {
      // the target can be in any status, and BeforeStatus is its initial one
      anyStatus: false,
      // true: becomes visible, false: becomes invisible, null: does not change
      ...(isOnLocation ? {} : { afterVisibility: null }),
    },
    relations: [
      { name: "BeforeStatus", type: `${target}-status`, required: true },
      // a status change is the only possible effect on a location
      { name: "AfterStatus", type: `${target}-status`, required: isOnLocation },
      ...(isOnLocation ? [] : [{ name: "ToLocation", type: "location" }]),
    ],
  };
}

/** A beforeSave for what a character does by itself: see movement.js */
function checkMovingCharacter(data, row) {
  const values = { ...row, ...data };
  checkMovement(values);
  if (!values.movement) return { ...data, within: null };
  const character = getEntityRepo("character-status").findById(values.BeforeStatusId)?.getCharacter();
  if (character && character === story.getMainCharacter()) {
    throw new Error("the main character cannot wander, or follow itself");
  }
  for (const id of data.within ?? []) if (!Location.findById(id)) throw new Error(`location ${id} not found`);
  return { ...data, within: normalizeWithin(values) };
}

function createConsequenceType({ owner, ownerColumn, supplement, target, isReceive, isTimed }) {
  const effects = getEffects(target);
  return {
    fields: {
      afterText: null,
      // the status does not inherit the action. The row has no effects, and its target is the owner itself
      negated: false,
      // see rule-types.js
      conditions: null,
      // nobody asked for what happens without a command, so there is no answer
      ...(isTimed ? { moment: null } : { otherwiseText: null }),
      // what the player reads when the character arrives: afterText is for when it leaves
      ...(isTimed && target === "character" ? { arrivalText: null, movement: null, within: null } : {}),
      // the supplement can be in any status, and SupplementStatus is its initial one
      ...(supplement ? { anySupplementStatus: false } : {}),
      ...effects.fields,
    },
    beforeSave(data, row) {
      if (isTimed) checkMoment({ ...row, ...data });
      if (isTimed && target === "character") data = checkMovingCharacter(data, row);
      return checkConsequence(target)(checkNegated(`${owner}-status`, ownerColumn)(data, row), row);
    },
    relations: [
      ...(isTimed ? [] : [{ name: "Action", type: "word", required: true }]),
      { name: ownerColumn.replace(/Id$/, ""), type: `${owner}-status`, required: true },
      ...(isReceive ? [{ name: "GivenVariable", type: "variable", required: true }] : []),
      ...effects.relations,
      ...PAGES,
      ...(supplement
        ? [
            { name: "Preposition", type: "word", required: true },
            { name: "SupplementStatus", type: `${supplement}-status`, required: true },
          ]
        : []),
    ],
    afterSave({ row, changed }) {
      if (isTimed) addReservedWords(TIME_WORDS, { changed });
      // an older story does not have the command which prints the score
      const variable = target === "variable" && Variable.findById(row.VariableId);
      if (variable && isScoreVariable(variable.name)) addReservedWords(SCORE_WORDS, { changed });
    },
    deletable: true,
  };
}

/** Throws if a consequence uses an entity which is being deleted, or was deleted, and says which one */
function checkUnused(name, isUser) {
  for (const { type, owner, ownerColumn } of consequenceTypes) {
    const user = getEntityRepo(type).findAll().find(isUser);
    if (!user) continue;
    const status = getEntityRepo(`${owner}-status`).findById(user[ownerColumn]);
    const ownerName = getEntityRepo(owner).findById(status?.[OWNER_COLUMNS[owner]])?.name;
    throw new Error(`"${name}" is used by a consequence of "${ownerName}" (${status?.label})`);
  }
}

/** How the messages call a status: `lamp (lit)` */
function getStatusName(type, label, row) {
  const kind = type.replace(/-status$/, "");
  return `${getEntityRepo(kind).findById(row[OWNER_COLUMNS[kind]])?.name} (${label})`;
}

/**
 * Throws if a condition refers to a deleted row, or if a consequence changes the amounts in a deleted location, or lets a character go there. To be called when all the operations are done, because the consequence can be
 * deleted with it, and because a location can be deleted with a thing or a character
 */
const checkNoConditionOn = (type, { id, name, label, ...row }) =>
  checkUnused(name ?? getStatusName(type, label, row), (row) => hasConditionOn(row, type, id) || (type === "location" && (changesAmountIn(row, id) || movesWithin(row, id))));

// variables //////////////////////////////////////////////////////////////////////////////////////

// where the values of the variables can be written, by type
const TEXT_FIELDS = Object.freeze({
  "thing-status": ["description"],
  "location-status": ["description", "darkDescription"],
  "location-x-location": ["feedback"],
  "character-status": ["description", "brief", "presence"],
  ...Object.fromEntries(Object.keys(OWNER_COLUMNS).map((kind) => [`${kind}-status-possibility`, ["feedback"]])),
  ...Object.fromEntries(consequenceTypes.map(({ type }) => [type, ["afterText", "arrivalText", "otherwiseText"]])),
  text: ["text"],
  variable: ["inventoryText", "oneText", "increaseText", "decreaseText"],
});

/** The texts, and the fields of what can be taken and dropped, normalized: see amounts.js. It throws if they are wrong */
function checkItem(data, row) {
  const values = { ...row, ...data };
  const itemName = normalizeName(values.itemName ?? "") || null;
  const texts = Object.fromEntries(
    TEXT_FIELDS.variable.filter((field) => data[field] != null).map((field) => {
      if (typeof data[field] !== "string") throw new Error("each text of a variable must be a text");
      return [field, data[field].trim()];
    }),
  );
  if (!itemName) return { ...data, ...texts, itemName, itemSingular: null, oneText: null, amounts: null };

  if (isScoreVariable(values.name ?? "")) throw new Error(`"${values.name}" cannot be taken and dropped`);
  if (!{ ...values, ...texts }.inventoryText) throw new Error("the text in the inventory is missing");
  const isTaken = Variable.findAll().some((other) => other.id !== row?.id && other.itemName && isSameName(other.itemName, itemName));
  if (isTaken) throw new Error(`another variable can be taken with the name "${itemName}"`);
  const singular = normalizeName(values.itemSingular ?? "") || null;
  const amounts = Object.entries(values.amounts ?? {});
  for (const [id, amount] of amounts) {
    if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("the amount in a location must be a whole number, at least 0");
    if (data.amounts && !Location.findById(Number(id))) throw new Error(`location ${id} not found`);
  }
  return {
    ...data,
    ...texts,
    itemName,
    itemSingular: singular && !isSameName(singular, itemName) ? singular : null,
    amounts: Object.fromEntries(amounts.filter(([id, amount]) => amount > 0 && Number(id) !== getMainInventoryId())),
  };
}

/** The words of what can be taken: the name, and the singular, which is a synonym of it */
function updateItemWords({ row, before, ...others }) {
  const context = { row, before, ...others };
  const kind = "variable";
  const { itemName, itemSingular } = row;
  const oldWord = before?.itemName && Word.findNameWord(before.itemName, kind);
  if (oldWord && before.itemSingular && (before.itemSingular !== itemSingular || !itemName)) {
    const old = findSynonyms(oldWord, kind).find(({ text }) => text === before.itemSingular);
    if (old) dropKind(old, kind, context);
  }
  if (!itemName) {
    if (before?.itemName) removeNameWord(kind, before.itemName, context);
    return;
  }
  if (!before?.itemName) {
    addReservedWords(AMOUNT_WORDS, context);
    addNameWord(kind, itemName, context);
  } else if (before.itemName !== itemName) {
    renameNameWord(kind, before.itemName, itemName, context);
  }
  const word = Word.findNameWord(itemName, kind);
  if (!itemSingular || findSynonyms(word, kind).some(({ text }) => text === itemSingular)) return;
  const flags = { [KIND_FLAGS[kind]]: true, protected: true };
  context.save("word", { text: itemSingular, type: WordType.name, CanonicalId: word.id, ...flags });
}

const variable = {
  fields: {
    name: null,
    value: 0,
    words: null,
    inventoryText: null,
    hiddenIfZero: false,
    increaseText: null,
    decreaseText: null,
    itemName: null,
    itemSingular: null,
    oneText: null,
    amounts: null,
    builder_notes: null,
  },
  beforeSave(data, row) {
    if (data.value != null && data.value !== "" && !Number.isSafeInteger(data.value)) {
      throw new Error("the value of a variable must be a whole number");
    }
    const wordsError = getWordsError(data.words);
    if (wordsError) throw new Error(wordsError);
    if (data.words) data = { ...data, words: normalizeWords(data.words) };
    data = checkItem(data, row);
    if (row && (data.name === undefined || data.name === row.name)) return data;
    if (row && isScoreVariable(row.name)) throw new Error(`"${row.name}" is a predefined variable: it cannot be renamed`);
    const name = (data.name ?? "").trim();
    if (!name) throw new Error("missing name");
    if (!isVariableName(name)) throw new Error("the name of a variable can only have letters, digits and _");
    if (isAutomaticVariable(name)) throw new Error(`"${name}" is an automatic variable: choose another name`);
    const isTaken = Variable.findAll().some((other) => other.id !== row?.id && isSameVariable(other.name, name));
    if (isTaken) throw new Error(`a variable named "${name}" already exists`);
    return { ...data, name };
  },
  afterSave(context) {
    const { row, before, save, changed } = context;
    updateItemWords(context);
    if (isScoreVariable(row.name)) addReservedWords(SCORE_WORDS, { changed });
    if (!before || before.name === row.name) return;
    for (const [type, fields] of Object.entries(TEXT_FIELDS)) {
      for (const other of getEntityRepo(type).findAll()) {
        const renamed = fields
          .filter((field) => other[field])
          .map((field) => [field, renamePlaceholders(other[field], before.name, row.name)])
          .filter(([field, text]) => text !== other[field]);
        if (renamed.length > 0) save(type, { id: other.id, ...Object.fromEntries(renamed) });
      }
    }
    const statusLine = mapStatusLine(story.statusLine, (text) => renamePlaceholders(text, before.name, row.name));
    // it is replaced only if it is different, because this is how saveChanges knows it
    if (JSON.stringify(statusLine) !== JSON.stringify(story.statusLine)) story.statusLine = statusLine;
  },
  deletable: true,
  beforeDelete({ id, name }) {
    if (isScoreVariable(name)) throw new Error(`"${name}" is a predefined variable: it cannot be deleted`);
    checkUnused(name, (row) => usesVariable(row, id));
  },
  afterDelete(context) {
    const { itemName, itemSingular } = context.row;
    if (itemName) updateItemWords({ ...context, row: { itemName: null }, before: { itemName, itemSingular } });
  },
};

///////////////////////////////////////////////////////////////////////////////////////////////////

const entityTypes = Object.freeze({
  thing,
  location,
  character,

  "thing-status": withLight(withContents(createStatusType("thing", ["description"])), "light"),
  "location-status": withLight(withNoImage(createStatusType("location", ["description", "darkDescription"], PAGES)), "dark"),
  "character-status": withLight(
    createStatusType("character", ["brief", "presence", "reference", "description"], PAGES),
    "light",
  ),

  "thing-status-possibility": createPossibilityType("thing"),
  "location-status-possibility": createPossibilityType("location"),
  "character-status-possibility": createPossibilityType("character"),

  "location-x-location": {
    fields: { negated: false, feedback: "" },
    beforeSave(data, row) {
      const { ToLocationId, VerbId } = { ...row, ...data };
      const verb = Word.findById(VerbId);
      const isUseful = canHaveFeedback(ToLocationId, (verb?.getCanonical() ?? verb)?.text);
      return checkNegated("location-status", "FromStatusId")(isUseful ? data : { ...data, feedback: "" }, row);
    },
    relations: [
      { name: "FromStatus", type: "location-status", required: true },
      { name: "Direction", type: "word", required: true },
      { name: "ToLocation", type: "location" },
      { name: "Verb", type: "word" },
    ],
    deletable: true,
  },

  ...Object.fromEntries(consequenceTypes.map((definition) => [definition.type, createConsequenceType(definition)])),

  word: {
    fields: {
      text: "",
      type: null,
      ...Object.fromEntries(Object.values(KIND_FLAGS).map((flag) => [flag, false])),
      complementPosition: null,
      supplementPosition: null,
      reserved: false,
      protected: false,
      builder_notes: null,
    },
    relations: [{ name: "Canonical", type: "word" }],
    afterSave({ row, save }) {
      // a word which is not a synonym of another one is its own canonical word
      if (!row.CanonicalId) row.setCanonical(row);
      // a synonym cannot name what its canonical word does not
      const canonical = row.getCanonical();
      if (!canonical) return;
      for (const word of Word.findAll().filter(({ CanonicalId }) => CanonicalId === canonical.id)) {
        const wrong = getKinds(word).filter((kind) => !hasKind(canonical, kind));
        const flags = Object.fromEntries(wrong.map((kind) => [KIND_FLAGS[kind], false]));
        if (wrong.length > 0) save("word", { id: word.id, ...flags });
      }
    },
    deletable: true,
    beforeDelete({ text, reserved }) {
      if (reserved) throw new Error(`"${text}" is a reserved word`);
    },
    afterDelete(context) {
      removeReferences("word", context);
      // a direction needs a location, a verb or a feedback, unless it negates the inherited one
      context.remove(
        "location-x-location",
        (row) => !row.ToLocationId && !row.VerbId && !row.feedback && !row.negated,
      );
    },
  },

  "text-group": {
    fields: { name: "" },
    /** `data.texts` has all the texts of the group: those which are not there are deleted */
    afterSave({ row, data, save, remove }) {
      if (!data.texts) return;
      const ids = data.texts.map(({ id, text, position }) => {
        const existingId = Text.findById(id)?.id ?? null;
        return save("text", { id: existingId, text, position, TextGroupId: row.id }).id;
      });
      remove("text", (text) => text.TextGroupId == row.id && !ids.includes(text.id));
    },
    deletable: true,
    beforeDelete({ id, name }) {
      if (story.introId == id) throw new Error(`"${name}" is the intro of the story`);
    },
    afterDelete: (context) => removeReferences("text-group", context),
  },

  text: {
    fields: { text: "", position: 0 },
    relations: [{ name: "TextGroup", type: "text-group", required: true }],
  },

  // the memories of a character: the texts it has already seen
  "character-x-text-group": {
    relations: [
      { name: "Character", type: "character", required: true },
      { name: "TextGroup", type: "text-group", required: true },
    ],
    deletable: true,
  },

  variable,

  "entity-folder": {
    fields: { path: "" },
    beforeSave(data, row) {
      const path = normalizePath(data.path);
      if (!path) throw new Error("missing path");
      if (row && row.path !== path && EntityFolder.findByPath(path)) throw new Error(`folder "${path}" already exists`);
      return { ...data, path };
    },
    findExisting: ({ path }) => EntityFolder.findByPath(path),
  },
});

exports.entityTypes = entityTypes;
exports.checkNoConditionOn = checkNoConditionOn;
