// The locations and the exits of the open story, for the map
import { getHiddenLocationIds } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
import { INITIAL_STATUS, resolveInherited } from "../../../../../../aftertaste/brew/engine/adb/inheritance.js";

// An exit with this verb needs only the direction, as one without a verb
const DEFAULT_VERB = "go";

/**
 * @param {Object} data - The rows of dataMap, and the story. `characters` are always the written ones, while
 *   `playedCharacters` are those of the game which the builder is showing, if any: they are in the locations instead of the
 *   others, and only then the current statuses are marked. `things` are those which the builder is showing
 * @returns {{ locations: Object[], exits: Object[], startId: string|null }} The ids of the locations are strings, as the
 *   library needs, and their positions are in units of the grid
 */
export function createStoryMap({ story, locations, locationStatuses, directions, words, characters, playedCharacters = null, things = [] }) {
  const positions = story?.locationPositions ?? {};
  const wordsById = new Map(words.map((word) => [word.id, word]));

  const initialStatuses = new Map(
    locationStatuses.filter(({ label }) => label === INITIAL_STATUS).map((status) => [status.LocationId, status]),
  );

  const getCanonicalText = (id) => {
    const word = wordsById.get(id);
    return (wordsById.get(word?.CanonicalId) ?? word)?.text;
  };

  const isMain = ({ name }) => name === story?.mainCharacterName;
  const getCharacters = (locationId) =>
    (playedCharacters ?? characters)
      .filter(({ LocationId }) => LocationId === locationId)
      .map((row) => ({
        id: row.id,
        name: row.name,
        isProtected: Boolean(row.protected),
        isMain: isMain(row),
        // the main character is usually written as invisible, but it is the player
        isInvisible: !row.visible && !isMain(row),
      }))
      .sort((a, b) => b.isMain - a.isMain || a.name.localeCompare(b.name));

  const thingsByLocation = Map.groupBy(things, ({ LocationId }) => LocationId);
  const getThings = (locationId) =>
    (thingsByLocation.get(locationId) ?? [])
      .map((row) => ({
        id: row.id,
        name: row.name,
        isProtected: Boolean(row.protected),
        isInvisible: !row.visible,
        container: row.container ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

  const hiddenIds = getHiddenLocationIds(characters, things);
  const shown = locations
    .filter((location) => !hiddenIds.has(location.id) && positions[location.id])
    .map((location) => {
      const { x, y, layer } = positions[location.id];
      const statuses = locationStatuses
        .filter(({ LocationId }) => LocationId === location.id)
        .map(({ id, label }) => ({
          id,
          label: label || "(No label)",
          ...(playedCharacters && { isCurrent: id === location.StatusId }),
        }))
        .sort((a, b) => (b.label === "initial") - (a.label === "initial") || a.id - b.id);
      return {
        id: String(location.id),
        name: location.name,
        isProtected: Boolean(location.protected),
        x,
        y,
        layer,
        statuses,
        characters: getCharacters(location.id),
        things: getThings(location.id),
      };
    });

  // the exits of each status, also those which it inherits
  const rowsByStatus = Map.groupBy(directions, ({ FromStatusId }) => FromStatusId);
  const getRows = (statusId) => rowsByStatus.get(statusId) ?? [];
  const effective = locationStatuses.flatMap(({ id, label, LocationId }) => {
    const initial = label === INITIAL_STATUS ? null : initialStatuses.get(LocationId);
    return resolveInherited(getRows(id), initial ? getRows(initial.id) : [], ({ DirectionId }) =>
      getCanonicalText(DirectionId),
    ).map(({ row }) => ({ row, statusId: id }));
  });
  // in the order of the rows, because the first exit of a connection gives it its name
  const order = new Map(directions.map((row, index) => [row, index]));
  effective.sort((a, b) => order.get(a.row) - order.get(b.row));

  const known = new Set(shown.map(({ id }) => id));
  const owners = new Map(locationStatuses.map(({ id, LocationId }) => [id, String(LocationId)]));
  const exits = effective
    .map(({ row: { DirectionId, ToLocationId, VerbId }, statusId }) => {
      const verb = getCanonicalText(VerbId);
      return {
        from: owners.get(statusId),
        status: statusId,
        direction: getCanonicalText(DirectionId),
        to: String(ToLocationId),
        verb: verb && verb !== DEFAULT_VERB ? verb : null,
      };
    })
    // a direction can have only a verb
    .filter(({ from, to }) => known.has(from) && known.has(to));

  const startId = String(characters.find(isMain)?.LocationId);
  return { locations: shown, exits, startId: known.has(startId) ? startId : null };
}
