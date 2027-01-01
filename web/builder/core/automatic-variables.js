import { AUTOMATIC_VARIABLES, isSameVariable } from "../../../aftertaste/brew/engine/utils/variable-names.js";
import { dataMap } from "./db/data-map.svelte.js";
import { liveMode } from "./live-mode.svelte.js";

/** The names of the automatic variables, without those which a variable of an older story replaces */
export const getAutomaticNames = () =>
  AUTOMATIC_VARIABLES.filter((name) => !(dataMap.get("variable") ?? []).some((other) => isSameVariable(other.name, name)));

/** With their words and their values: those of the game in the live mode, otherwise those at the start of the story. It is reactive */
export function getAutomaticVariables() {
  const mainCharacterName = dataMap.get("story")?.mainCharacterName;
  const hero = (dataMap.get("character") ?? []).find(({ name }) => name === mainCharacterName);
  const values = {
    location: (dataMap.get("location") ?? []).find(({ id }) => id === hero?.LocationId)?.name ?? "",
    turns: liveMode.turns,
    chance: liveMode.chance,
  };
  const words = dataMap.get("story")?.automaticWords;
  return getAutomaticNames().map((name) => ({ id: name, name, value: values[name], words: words?.[name] ?? null }));
}
