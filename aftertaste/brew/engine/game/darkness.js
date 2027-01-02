const { getContainersAround } = require("../adb/containers");
const { Character } = require("../adb/entities/character");
const { Location } = require("../adb/entities/location");
const { Thing } = require("../adb/entities/thing");
const { givesLight, isStatusDark } = require("../adb/light");
const story = require("./story");

const withInitial = (status) => [status, status?.getInitialStatus()];
const needsLight = (location) => isStatusDark(...withInitial(location.getStatus()));
const isLight = (entity) => givesLight(...withInitial(entity.getStatus()));

/** Where the light of a thing arrives: the location or the inventory where it is, or null if something closed is around it */
function findLitPlace(thing, things) {
  const containers = getContainersAround(thing.LocationId, things);
  if (!containers.every((container) => container.visible && container.showsContents())) return null;
  return (containers.at(-1) ?? thing).LocationId;
}

/**
 * Whether nobody can see in a location: its status is dark, and there is no light. The lights are the visible things and
 * characters which are there, and what these characters carry. The main character counts also if it is not visible
 */
function isDark(location) {
  if (!needsLight(location)) return false;
  const hero = story.getMainCharacter();
  const characters = Character.findAllByWhere({ LocationId: location.id }).filter(
    (character) => character.visible || character === hero,
  );
  if (characters.some(isLight)) return false;
  const places = [location.id, ...characters.map(({ InventoryId }) => InventoryId)];
  const things = Thing.findAll();
  return !things.some((thing) => thing.visible && isLight(thing) && places.includes(findLitPlace(thing, things)));
}

/** Whether the main character cannot see. Then only what it carries can be used */
const isDarkHere = () => isDark(story.getMainCharacter().getLocation());

/** The location where something is, also through containers, closed or not, and who carries it. Null if it is nowhere */
function findPlace(entity) {
  if (entity instanceof Location) return entity;
  let locationId = entity.LocationId;
  if (entity instanceof Thing) {
    locationId = (getContainersAround(locationId, Thing.findAll()).at(-1) ?? entity).LocationId;
    const [carrier] = locationId ? Character.findAllByWhere({ InventoryId: locationId }) : [];
    if (carrier) locationId = carrier.LocationId;
  }
  return locationId ? Location.findById(locationId) : null;
}

/**
 * Whether the location where something is needs a light, whatever lights are there. Undefined if it is nowhere
 * @param {Thing|Location|Character} entity - A location is where it is itself
 */
function isLightNeededBy(entity) {
  const place = findPlace(entity);
  return place ? needsLight(place) : undefined;
}

exports.isLightNeededBy = isLightNeededBy;
exports.isDark = isDark;
exports.isDarkHere = isDarkHere;
