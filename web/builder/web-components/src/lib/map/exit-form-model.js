// What the form of an exit shows, on the map
import { OPPOSITES } from "./map-model.js";

/** The status which is shown first: the initial one, or the first with an exit in the direction if that has none */
export function chooseStatus(statuses, hasExit) {
  return (statuses.find(({ id }) => hasExit(id)) ?? statuses[0])?.id ?? null;
}

/**
 * The exit which is lost when an exit is saved together with its way back, because the target already leads elsewhere in
 * the opposite direction. The way back is in only one status of the target: see findTargetStatus in directions.js
 * @param {{ from: number, direction: string, to: number|null }} exit - The ids of the locations
 * @param {Object} data - The rows of dataMap
 * @returns {{ from: number, direction: string, to: number }|null}
 */
export function findReplacedExit({ from, direction, to }, { locations, locationStatuses, directions, words }) {
  if (!to || to === from) return null;
  const statuses = locationStatuses.filter(({ LocationId }) => LocationId === to);
  const currentId = locations.find(({ id }) => id === to)?.StatusId;
  const status =
    statuses.find(({ label }) => label === "initial") ?? statuses.find(({ id }) => id === currentId) ?? statuses[0];
  const word = words.find(({ type, text }) => type === "direction" && text === OPPOSITES[direction]);
  if (!status || !word) return null;
  const existing = directions.find((row) => row.FromStatusId === status.id && row.DirectionId === word.id);
  if (!existing?.ToLocationId || existing.ToLocationId === from) return null;
  return { from: to, direction: word.text, to: existing.ToLocationId };
}
