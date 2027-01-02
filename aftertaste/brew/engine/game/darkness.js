const { getContainersAround } = require("../adb/containers");
const { Character } = require("../adb/entities/character");
const { Thing } = require("../adb/entities/thing");
const { givesLight, isStatusDark } = require("../adb/light");
const story = require("./story");

const withInitial = (status) => [status, status?.getInitialStatus()];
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
  if (!isStatusDark(...withInitial(location.getStatus()))) return false;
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

exports.isDark = isDark;
exports.isDarkHere = isDarkHere;
