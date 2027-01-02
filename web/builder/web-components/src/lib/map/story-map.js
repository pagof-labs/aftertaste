// The locations and the exits of the open story, for the map
import { getAmountsIn } from "../amounts.js";
import { getHiddenLocationIds } from "../../../../../../aftertaste/brew/engine/adb/containers.js";
import { DEFAULT_VERB } from "../../../../../../aftertaste/brew/engine/adb/exits.js";
import { INITIAL_STATUS, resolveInherited } from "../../../../../../aftertaste/brew/engine/adb/inheritance.js";

/**
 * @param {Object} data - The rows of dataMap, and the story. `characters` are always the written ones, while
 *   `playedCharacters` are those of the game which the builder is showing, if any: they are in the locations instead of the
 *   others, and only then the current statuses are marked. `things` and `variables` are those which the builder
 *   is showing
 * @returns {{ locations: Object[], exits: Object[], startId: string|null, mainCharacterLocationId: string|null }} The ids of
 *   the locations are strings, as the library needs, and their positions are in units of the grid. `startId` is where the
 *   main character is in the written story, and `mainCharacterLocationId` where they are now, also in a game
 */
export function createStoryMap({ story, locations, locationStatuses, directions, words, characters, playedCharacters = null, things = [], variables = [] }) {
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
  const getAmounts = (locationId) =>
    getAmountsIn(locationId, { variables, characters, story }).map(({ variable, label }) => ({
      type: "variable",
      id: variable.id,
      name: label,
      isProtected: Boolean(variable.protected),
      isInvisible: false,
      things: [],
    }));
  /** Each one with those which it contains. At the end, the amounts of the variables. What is nowhere is not in a thing without contents */
  const getThings = (locationId) => [
    ...(thingsByLocation.get(locationId) ?? [])
      .map((row) => ({
        id: row.id,
        name: row.name,
        isProtected: Boolean(row.protected),
        isInvisible: !row.visible,
        container: row.container ?? null,
        things: row.ContentsId ? getThings(row.ContentsId) : [],
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    ...getAmounts(locationId),
  ];

  const inventoryIds = new Map((playedCharacters ?? characters).map(({ id, InventoryId }) => [id, InventoryId]));
  /** The characters in a location who carry something, with their things */
  const getCarriers = (locationId) =>
    getCharacters(locationId)
      .map((character) => {
        const inventoryId = inventoryIds.get(character.id);
        return { ...character, things: inventoryId ? getThings(inventoryId) : [] };
      })
      .filter(({ things }) => things.length > 0);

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
        carriers: getCarriers(location.id),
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
    // a direction can have only a verb or a feedback
    .filter(({ from, to }) => known.has(from) && known.has(to));

  const findMainLocationId = (rows) => {
    const id = String(rows.find(isMain)?.LocationId);
    return known.has(id) ? id : null;
  };
  return {
    locations: shown,
    exits,
    startId: findMainLocationId(characters),
    mainCharacterLocationId: findMainLocationId(playedCharacters ?? characters),
  };
}
