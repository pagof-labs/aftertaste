/**
 * The things which can contain others, such as a chest or a table. Shared by the worker and the page, so it works on plain
 * rows. Do not require entities here, or they end up in the page bundles.
 *
 * `Thing.container` is the preposition which a container wants, or null if the thing is not a container. What it contains
 * is in a hidden location of its own, `Thing.ContentsId`, as the inventory of a character.
 */

/** By preposition: a table is a surface, whose contents can always be reached */
const CONTAINERS = Object.freeze(["in", "on"]);

/** The values of `ThingStatus.contents`: what the player can do with the contents. "visible" ones cannot be reached */
const ACCESS = Object.freeze({ hidden: "hidden", visible: "visible", reachable: "reachable" });

const isAccess = (value) => Object.hasOwn(ACCESS, value);

/**
 * What the player can do with the contents of a container
 * @param {Object} thing
 * @param {Object|null} status - Its current status
 * @param {Object|null} [initialStatus] - From which the status inherits, if it is another one
 * @returns {string|null} See ACCESS. Null if the thing is not a container
 */
function getAccess(thing, status, initialStatus = null) {
  if (!thing.container) return null;
  if (thing.container === "on") return ACCESS.reachable;
  return status?.contents ?? initialStatus?.contents ?? ACCESS.reachable;
}

/**
 * The containers around what is in a location, from the inner to the outer one. None if it is not a hidden location
 * @param {number|null} locationId
 * @param {Object[]} things - All of them
 */
function getContainersAround(locationId, things) {
  const containers = [];
  let id = locationId;
  while (id) {
    const container = things.find(({ ContentsId }) => ContentsId === id);
    // a circle can only be in a wrong story, but it must not block everything
    if (!container || containers.includes(container)) break;
    containers.push(container);
    id = container.LocationId;
  }
  return containers;
}

/** Whether what is in a location is inside a container, also through other ones */
const isInside = (locationId, container, things) =>
  getContainersAround(locationId, things).some(({ id }) => id === container.id);

/** Whether a thing is in a location, also inside the containers which are there. The location can be a hidden one */
const isThingIn = (thing, locationId, things) =>
  thing.LocationId === locationId ||
  getContainersAround(thing.LocationId, things).some(({ LocationId }) => LocationId === locationId);

/** The ids of the locations which are not places: the inventories of the characters and the contents of the things */
const getHiddenLocationIds = (characters, things) =>
  new Set(
    [...(characters ?? []).map(({ InventoryId }) => InventoryId), ...(things ?? []).map(({ ContentsId }) => ContentsId)].filter(
      Boolean,
    ),
  );

exports.CONTAINERS = CONTAINERS;
exports.ACCESS = ACCESS;
exports.isAccess = isAccess;
exports.getAccess = getAccess;
exports.getContainersAround = getContainersAround;
exports.isInside = isInside;
exports.isThingIn = isThingIn;
exports.getHiddenLocationIds = getHiddenLocationIds;
