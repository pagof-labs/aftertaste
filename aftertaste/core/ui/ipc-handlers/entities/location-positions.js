const { getHiddenLocationIds } = require("../../../../brew/engine/adb/containers");
const { Character } = require("../../../../brew/engine/adb/entities/character");
const { Location } = require("../../../../brew/engine/adb/entities/location");
const { LocationStatus } = require("../../../../brew/engine/adb/entities/location-status");
const { LocationXLocation } = require("../../../../brew/engine/adb/entities/location-x-location");
const { Thing } = require("../../../../brew/engine/adb/entities/thing");
const { Word } = require("../../../../brew/engine/adb/entities/word");
const story = require("../../../../brew/engine/game/story");
const { changeLayer, placeLocations } = require("./location-layout");

/** The exits of all the locations. Those of the initial statuses come first */
function getExits() {
  const exits = LocationXLocation.findAll().map(({ id, FromStatusId, ToLocationId, DirectionId }) => {
    const status = LocationStatus.findById(FromStatusId);
    const word = Word.findById(DirectionId);
    return {
      id,
      isInitial: status?.label === "initial",
      from: status?.LocationId,
      direction: (word?.getCanonical() ?? word)?.text,
      to: ToLocationId, // null if it has only a verb
    };
  });
  return exits.sort((a, b) => b.isInitial - a.isInitial || a.id - b.id);
}

/** Gives a position on the map of the builder to the locations which have none. See placeLocations */
function updateLocationPositions() {
  const hiddenIds = getHiddenLocationIds(Character.findAll(), Thing.findAll());
  const ids = Location.findAll()
    .map(({ id }) => id)
    .filter((id) => !hiddenIds.has(id))
    .sort((a, b) => a - b);
  const map = { ids, exits: getExits(), startId: story.getMainCharacter()?.LocationId };
  story.locationPositions = placeLocations(map, story.locationPositions);
}

/**
 * Moves the locations which the user dragged. They stay on their layer
 * @param {Object<number, { x: number, y: number }>} positions - By location, in units of the grid
 */
function moveLocations(positions) {
  const moved = Object.entries(positions).map(([id, { x, y }]) => {
    const position = story.locationPositions[id];
    if (!position) throw new Error(`location ${id} is not on the map`);
    if (!Number.isInteger(x) || !Number.isInteger(y)) throw new Error(`wrong position of location ${id}`);
    return [id, { x, y, layer: position.layer }];
  });
  story.locationPositions = { ...story.locationPositions, ...Object.fromEntries(moved) };
}

/**
 * Moves a location to another layer of the map
 * @param {number|string} id
 * @param {number} layers - How many: 1 for the layer above, -1 for the one below
 */
function moveToLayer(id, layers) {
  if (!story.locationPositions[id]) throw new Error(`location ${id} is not on the map`);
  if (!Number.isInteger(layers) || layers === 0) throw new Error(`wrong number of layers for location ${id}`);
  story.locationPositions = changeLayer(story.locationPositions, id, layers);
}

exports.updateLocationPositions = updateLocationPositions;
exports.moveLocations = moveLocations;
exports.moveToLayer = moveToLayer;
