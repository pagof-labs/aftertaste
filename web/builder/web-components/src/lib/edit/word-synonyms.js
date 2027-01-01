// The synonyms of a word: other words of the same type, which have it as "Canonical"
import { consequenceTypes } from "../../../../../../aftertaste/brew/engine/adb/consequence-types.js";
import { getKinds, hasKind } from "../../../../../../aftertaste/brew/engine/adb/word-kinds.js";
import { dataMap } from "../../../../core/db/data-map.svelte.js";

export const isSameText = (a, b) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

/** Whether a thing, a location or a character has this name. For a variable, it is the one of what can be taken */
export const isNameOfEntity = (kind, text) => (dataMap.get(kind) ?? []).some(({ name, itemName }) => (kind === "variable" ? itemName : name) === text);

/** Whether a verb is used by some consequences */
export const hasConsequences = ({ id }) =>
  consequenceTypes.some(({ type }) => dataMap.get(type)?.some((row) => row.ActionId === id));

/**
 * Why a word which exists cannot become a synonym of another one, or an empty string
 * @param {Object} word
 * @param {{ type: string, kinds: string[] }} canonical - Its type, and what it can name
 * @param {Object[]} words - All the words
 */
export function getSynonymError(word, canonical, words) {
  if (word.type !== canonical.type) return `it is a word of type ${word.type}`;
  if (word.reserved) return "it is a reserved word";
  if (word.CanonicalId && word.CanonicalId !== word.id) {
    return `it is a synonym of "${words.find(({ id }) => id === word.CanonicalId)?.text}"`;
  }
  if (words.some((other) => other.CanonicalId === word.id && other.id !== word.id)) return "it has synonyms of its own";
  if (word.type === "name") {
    const kinds = getKinds(word);
    const wrong = kinds.find((kind) => isNameOfEntity(kind, word.text) || !canonical.kinds.includes(kind));
    if (wrong) return `it is the name of a ${wrong}`;
  } else {
    if (word.protected) return "it is protected";
    // the game looks for those of the canonical word
    if (hasConsequences(word)) return "it has consequences of its own";
  }
  return "";
}

/**
 * The words which the player can use for an entity: the one of its name, and its synonyms
 * @param {"location" | "thing" | "character"} type
 * @param {{ name: string }} entity
 * @param {Object[]} words - All the words
 */
export function getWordsOfEntity(type, entity, words) {
  if (!entity?.name) return [];
  // like Word.findNameWord
  const matches = words.filter((word) => word.type === "name" && hasKind(word, type) && word.text === entity.name);
  const word = matches.find(({ id, CanonicalId }) => id === CanonicalId) ?? matches[0];
  if (!word) return [];
  const canonicalId = word.CanonicalId ?? word.id;
  return words.filter((other) => hasKind(other, type) && (other.id === canonicalId || other.CanonicalId === canonicalId));
}
