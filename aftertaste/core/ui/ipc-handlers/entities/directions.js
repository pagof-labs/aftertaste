const { Location } = require("../../../../brew/engine/adb/entities/location");
const { LocationStatus } = require("../../../../brew/engine/adb/entities/location-status");
const { LocationXLocation } = require("../../../../brew/engine/adb/entities/location-x-location");
const { Word, WordType } = require("../../../../brew/engine/adb/entities/word");

const TYPE = "location-x-location";

const OPPOSITES = {
  north: "south",
  south: "north",
  east: "west",
  west: "east",
  northeast: "southwest",
  southwest: "northeast",
  northwest: "southeast",
  southeast: "northwest",
  up: "down",
  down: "up",
};

function findOppositeWord(directionId) {
  const word = Word.findById(directionId);
  if (word?.type !== WordType.direction || !OPPOSITES[word.text]) return null;
  return Word.findAllByWhere({ type: WordType.direction, text: OPPOSITES[word.text] })[0] ?? null;
}

/** The row of a status, also if it is negated, but not the inherited one */
const findDirection = (FromStatusId, DirectionId) => LocationXLocation.findAllByWhere({ FromStatusId, DirectionId })[0];

/** The status of the target location which gets the reverse direction: the initial one, the current one, or any */
function findTargetStatus(locationId) {
  const statuses = LocationStatus.findAllByField("LocationId", locationId);
  const currentStatusId = Location.findById(locationId)?.StatusId;
  return statuses.find((s) => s.label === "initial") ?? statuses.find((s) => s.id === currentStatusId) ?? statuses[0];
}

/**
 * Changes the direction which leads back from the target location, and deletes the one from the previous target, unless
 * another status of the source still leads there in the same direction, also because it inherits it.
 * A direction which leads to its own location has none: staying there when going north says nothing about south
 */
function setReverseDirection({ statusId, directionId, locationId, verbId }, oldLocationId, { save, remove }) {
  const sourceId = LocationStatus.findById(statusId).LocationId;
  const opposite = findOppositeWord(directionId);
  if (!sourceId || !opposite) return;

  const isStillUsed = () =>
    LocationStatus.findAllByField("LocationId", sourceId).some((status) =>
      LocationXLocation.findAllByFromStatus(status).some(
        ({ DirectionId, ToLocationId }) => DirectionId === directionId && ToLocationId === oldLocationId,
      ),
    );
  if (oldLocationId && oldLocationId !== locationId && oldLocationId !== sourceId && !isStillUsed()) {
    const reverse = findDirection(findTargetStatus(oldLocationId)?.id, opposite.id);
    if (reverse?.ToLocationId === sourceId) remove(TYPE, (row) => row === reverse);
  }

  const target = locationId && locationId !== sourceId ? findTargetStatus(locationId) : null;
  if (target) {
    save(TYPE, {
      id: findDirection(target.id, opposite.id)?.id ?? null,
      FromStatusId: target.id,
      DirectionId: opposite.id,
      ToLocationId: sourceId,
      VerbId: verbId,
      negated: false,
    });
  }
}

/**
 * Sets where a direction leads from a location status, or deletes it if it has no location, verb and feedback: then the
 * status inherits that of the initial one. If it is negated there is no exit, but it can have a feedback.
 * The way back changes only with the exit, and not with its feedback
 * @param {{ statusId: number, directionId: number, locationId: number|null, verbId: number|null, negated?: boolean, feedback?: string, withReverse: boolean }} direction
 * @param {{ save: Function, remove: Function }} context - See entity-types.js
 */
function setDirection(direction, { save, remove }) {
  const { statusId, directionId, negated = false, feedback, withReverse } = direction;
  const { locationId, verbId } = negated ? { locationId: null, verbId: null } : direction;
  const existing = findDirection(statusId, directionId);
  const oldLocationId = existing?.ToLocationId;
  const applied = LocationXLocation.findAllByFromStatus(LocationStatus.findById(statusId)).find(
    ({ DirectionId }) => DirectionId === directionId,
  );
  const isSameExit =
    (applied?.ToLocationId ?? null) === (locationId ?? null) && (applied?.VerbId ?? null) === (verbId ?? null);
  const isOnlyFeedback = isSameExit && feedback !== undefined && feedback !== (applied?.feedback ?? "");
  if (locationId || verbId || negated || feedback) {
    save(TYPE, {
      id: existing?.id ?? null,
      FromStatusId: statusId,
      DirectionId: directionId,
      ToLocationId: locationId,
      VerbId: verbId,
      negated,
      feedback,
    });
  } else if (existing) {
    remove(TYPE, (row) => row === existing);
  }
  if (withReverse && !isOnlyFeedback) setReverseDirection({ ...direction, locationId, verbId }, oldLocationId, { save, remove });
}

exports.setDirection = setDirection;
