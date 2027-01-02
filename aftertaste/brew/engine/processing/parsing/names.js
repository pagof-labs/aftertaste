/**
 * Finds what the player means with a name: "door", "big hammer", but also "hammer", if the author made it a synonym of two
 * names.
 *
 * The names in a sentence are copies of the words, made by createName and its variants, so that `chosen` can say which
 * entity one of them means without changing the word.
 */
const { i18n } = require("../../../../core/i18n");
const { Character } = require("../../adb/entities/character");
const { Location } = require("../../adb/entities/location");
const { findAmountsIn, getAmount } = require("../../adb/amounts");
const { ACCESS, isInside } = require("../../adb/containers");
const { Thing } = require("../../adb/entities/thing");
const { Word, WordEntityType, WordPosition, WordType } = require("../../adb/entities/word");
const { KINDS, hasKind } = require("../../adb/word-kinds");
const { Variable } = require("../../adb/entities/variable");
const { isDarkHere } = require("../../game/darkness");
const knowledge = require("./knowledge");

/** The quantity of a name which means all that there is */
const ALL = "all";

const lower = (text) => text.toLowerCase();
const isSame = (entity, other) => entity.constructor === other.constructor && entity.id === other.id;
const kindOf = (entity) => lower(entity.constructor.name);

const findNameWords = (text) =>
  Word.findAll().filter((word) => word.type === WordType.name && word.text && lower(word.text) === lower(text));

const isKnownAs = (word, kind) => hasKind(word, kind) && knowledge.knowsAs(word, kind);

/**
 * What a name is about, for the reply which says that it is not here: one of the kinds which the player knows. The things
 * come first, because the reply about a character tells that it exists
 */
const guessKind = (text) => {
  const words = findNameWords(text);
  return KINDS.find((kind) => words.some((word) => isKnownAs(word, kind)));
};

/**
 * A name in a sentence. If `chosen` is not null, it can only mean that entity. `entityType` is the kind of the entity, and
 * only a guess until it is found: see getReplyName. `quantity` is how many the player wants: a number, ALL, or null if it was not
 * typed. `fromId` is the only location where a variable is taken from, or null
 */
function createName(word, chosen = null) {
  const entityType = chosen ? kindOf(chosen) : guessKind(word.text);
  return Object.assign(Object.create(word), { chosen, entityType, quantity: null, fromId: null });
}

/** An ambiguous name, without a canonical word, as old stories have instead of a synonym of two names: those which end with it */
function createSpecialName(text) {
  return {
    text,
    type: WordType.name,
    entityType: WordEntityType.thing,
    chosen: null,
    getCanonical() {
      return this;
    },
  };
}

/**
 * "me": the main character, also if it is not visible. Without the word of the character, whose name the player may not know
 */
const createMe = (text, hero) => ({
  ...createSpecialName(text),
  entityType: WordEntityType.character,
  chosen: hero,
  isMe: true,
  quantity: null,
  fromId: null,
});

/** The name which the game uses for an entity, or null if it has no word: then the player cannot name it */
function createNameOf(entity) {
  const canonical = entity.constructor.getCanonicalName(entity);
  const word = canonical && Word.findNameWord(canonical, kindOf(entity));
  return word ? createName(word, entity) : null;
}

/** An entity which can be named: see findNameable */
const createNameable = (entity, place) => ({
  entity,
  isInInventory: false,
  isCarried: false,
  isReachable: true,
  ...place,
});

/** The variables of which there is something in a location. `amounts` has where, because the same one can be in many places */
const createAmounts = (locationId, place) =>
  findAmountsIn(locationId).map((variable) => {
    const nameable = createNameable(variable, place);
    return { ...nameable, amounts: [{ ...nameable, locationId, amount: getAmount(variable, locationId) }] };
  });

/** A thing, followed by its visible contents, also those inside other containers */
function withContents(thing, place = {}) {
  const nameable = createNameable(thing, place);
  const contentsPlace = {
    isCarried: nameable.isCarried,
    isReachable: nameable.isReachable && thing.getContentsAccess() === ACCESS.reachable,
  };
  return [
    nameable,
    ...thing.findVisibleContents().flatMap((other) => withContents(other, contentsPlace)),
    ...(thing.showsContents() ? createAmounts(thing.ContentsId, contentsPlace) : []),
  ];
}

/**
 * The entities which the main character can name, in the order in which they are looked for
 * @returns {Array<{ entity: Object, isInInventory: boolean, isCarried: boolean, isReachable: boolean }>} isInInventory is true
 *   only for what is directly in the inventory, and isCarried also for what is in a carried container. What is not
 *   reachable, as in a glass case, can only be examined. In the dark, only what is carried
 */
function findNameable(subject) {
  const inInventory = Thing.findAllByWhere({ LocationId: subject.getInventory().id, visible: true });
  const carried = [
    ...createAmounts(subject.InventoryId, { isInInventory: true, isCarried: true }),
    ...inInventory.flatMap((entity) => withContents(entity, { isInInventory: true, isCarried: true })),
  ];
  if (isDarkHere()) return carried;
  const inLocation = Thing.findAllByWhere({ LocationId: subject.LocationId, visible: true });
  const characters = Character.findAllByWhere({ LocationId: subject.LocationId, visible: true });
  return [
    ...createAmounts(subject.LocationId),
    ...inLocation.flatMap((entity) => withContents(entity)),
    ...carried,
    ...characters.map((entity) => createNameable(entity)),
  ];
}

/** Whether a name is a word of an entity. The same text can be a synonym of more than one, and the player may not know all */
const isNameOf = (name, entity) => {
  const canonical = entity.constructor.getCanonicalName(entity);
  if (canonical == null) return false;
  return findNameWords(name.text).some(
    (word) => word.getCanonical()?.text === canonical && isKnownAs(word, kindOf(entity)),
  );
};

/** Those of the entities which a name can mean */
function match(name, nameable) {
  const isAmbiguous = findNameWords(name.text).some((word) => !word.getCanonical() && knowledge.knows(word));
  const isEndOf = (canonical) => canonical != null && lower(canonical).endsWith(` ${lower(name.text)}`);
  return nameable.filter(
    ({ entity }) => isNameOf(name, entity) || (isAmbiguous && isEndOf(entity.constructor.getCanonicalName(entity))),
  );
}

/** The same variable in many places is only one candidate, which has all of them. The reachable ones come first */
function mergeAmounts(candidates) {
  const merged = [];
  for (const candidate of candidates) {
    const isVariable = candidate.entity instanceof Variable;
    const index = isVariable ? merged.findIndex(({ entity }) => entity === candidate.entity) : -1;
    if (index < 0) {
      merged.push(candidate);
      continue;
    }
    const found = merged[index];
    const first = !found.isReachable && candidate.isReachable ? candidate : found;
    merged[index] = { ...first, amounts: [...found.amounts, ...candidate.amounts] };
  }
  return merged;
}

/** Adds to the candidates how the game calls them in a question. Those which cannot be told apart become only one */
function addLabels(candidates) {
  const labelled = candidates.map((candidate) => {
    const { entity } = candidate;
    const isCharacter = entity instanceof Character;
    const label = isCharacter ? entity.getReference() : i18n.__("_definite", entity.constructor.getCanonicalName(entity));
    return { ...candidate, label };
  });
  return labelled.filter(({ label }, i) => labelled.findIndex((other) => lower(other.label) === lower(label)) === i);
}

/**
 * Finds what a name of a command means.
 * @param {Object} name - See createName
 * @param {Character} subject - The main character
 * @param {string} [position] - Where the verb needs it to be: see WordPosition
 * @param {Thing|null} [container] - If it is not null, only what is inside it, also in other containers
 * @returns {Object[]} As those of findNameable, also with a `label` if the player must choose. None if it is not here
 */
function findCandidates(name, subject, position, container = null) {
  if (name.isMe) return container ? [] : [createNameable(subject)];
  const things = container ? Thing.findAll() : [];
  const nameable = findNameable(subject).filter(
    ({ entity, amounts }) => {
      if (!container) return true;
      const locationId = entity instanceof Thing ? entity.LocationId : amounts?.[0].locationId;
      return Boolean(locationId) && isInside(locationId, container, things);
    },
  );
  // the place too has no name in the dark
  const location = container || isDarkHere() ? null : subject.getLocation();
  if (name.chosen) {
    if (location && isSame(name.chosen, location)) return [createNameable(location)];
  }

  const matching = name.chosen
    ? nameable.filter(({ entity }) => isSame(entity, name.chosen))
    : match(name, nameable);
  // what is in a carried bag can be dropped, and also taken out of it
  const isInPosition = ({ isInInventory, isCarried }) =>
    !position || (position === WordPosition.inventory ? isCarried : !isInInventory);
  // the wrong position is an error, but it must be about the right thing
  const inPosition = matching.filter(isInPosition);
  const found = mergeAmounts(inPosition.length > 0 ? inPosition : matching);
  if (found.length > 0) return found.length > 1 ? addLabels(found) : found;

  return location && !name.chosen && isNameOf(name, location) ? [createNameable(location)] : [];
}

/** The name to use in the replies: what the player typed, unless it can mean something else too */
function getReplyName(name, entity) {
  if (name.isMe) return name;
  const isExact =
    findNameWords(name.text).length === 1 && name.getCanonical().text === entity.constructor.getCanonicalName(entity);
  const replyName = isExact ? name : (createNameOf(entity) ?? name);
  // the same word can also be the name of something of another kind
  return Object.assign(Object.create(replyName), { entityType: kindOf(entity) });
}

/** The question about a name with many candidates. The answer goes in the name, and then `executor` can run again */
function askWhichOne(name, candidates) {
  const labels = candidates.map(({ label }) => label);
  const list = [labels.slice(0, -1).join(i18n.__("_list_separator_or")), labels.at(-1)].join(
    i18n.__("_list_last_separator_or"),
  );
  return { text: i18n.__("which_one", list), name, candidates, executor: null };
}

/**
 * All the ways to call an entity which the player knows: `names` are those which the game uses, and which cannot mean
 * another one
 */
function getTexts({ entity, label }) {
  const kind = kindOf(entity);
  const canonical = entity.constructor.getCanonicalName(entity);
  const words = Word.findAll().filter(
    (word) =>
      word.type === WordType.name && word.text && word.getCanonical()?.text === canonical && isKnownAs(word, kind),
  );
  // "the guard" can be John, but this is not the way to discover it
  const isNameKnown = words.some(({ text }) => text === canonical);
  const names = (isNameKnown ? [label, canonical] : [label]).map(lower);
  return { names, texts: [...names, ...words.map(({ text }) => text)].map(lower) };
}

/**
 * Understands the answer to a question: "the big one", "big".
 * @param {string[]|string} answer - The words without the ignored ones or, in Japanese, the whole text
 * @returns {Object[]} The candidates which it can mean
 */
function findAnswers({ candidates }, answer) {
  const isText = typeof answer === "string";
  const text = lower(isText ? answer : answer.join(" "));
  if (!text) return [];
  const options = candidates.map((candidate) => ({ candidate, ...getTexts(candidate) }));
  const isPart = ({ texts }) => {
    if (isText) return texts.some((other) => other.includes(text));
    const parts = texts.flatMap((other) => other.split(/\s+/));
    return answer.every((word) => parts.includes(lower(word)));
  };
  // "hammer" is the hammer, even if there is also the big hammer
  const tests = [({ names }) => names.includes(text), ({ texts }) => texts.includes(text), isPart];
  const found = tests.map((test) => options.filter(test));
  return (found.find(({ length }) => length === 1) ?? found[2]).map(({ candidate }) => candidate);
}

module.exports = {
  ALL,
  findNameable,
  createMe,
  createName,
  createNameOf,
  createSpecialName,
  findCandidates,
  getReplyName,
  askWhichOne,
  findAnswers,
};
