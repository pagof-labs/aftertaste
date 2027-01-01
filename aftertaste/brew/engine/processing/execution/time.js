const { Location } = require("../../adb/entities/location");
const { Variable } = require("../../adb/entities/variable");
const { variableConsequences } = require("../../adb/entities/variable-consequences");
const { timedConsequences } = require("../../adb/entities/zero-action-consequences");
const { consequenceTypes } = require("../../adb/consequence-types");
const story = require("../../game/story");
const { ucFirst } = require("../../utils/utils");
const { findNameable } = require("../parsing/names");
const { applyConsequences, findConsequences, planConsequences } = require("./actions/consequences");

/**
 * What happens without a command: the consequences of the statuses which have a moment instead of a verb. See MOMENTS of
 * consequence-types.js
 */
const TURN = "turn";

const entities = { ...timedConsequences, ...variableConsequences };
const TYPES = consequenceTypes.filter(({ isTimed }) => isTimed);
const TARGETS = ["thing", "location", "character", "variable"];

/** The things, the locations and the characters with these consequences in any of their statuses */
function findOwners() {
  const owners = TYPES.flatMap(({ entityName, owner }) =>
    entities[entityName].findAll().map((row) => row.getStatus()?.[`get${ucFirst(owner)}`]()),
  );
  return [...new Set(owners)].filter((owner) => owner?.getStatus());
}

/**
 * The consequences which apply in the current status of an owner
 * @returns {Array<{ owner: Object, target: string, row: Object, key: string }>} key is the same also if the row is inherited by
 *   another status
 */
function findActive(owner, moment) {
  const ownerName = owner.constructor.name;
  const find = (target, status) => entities[`Time${ownerName}On${target}`].findAllByParts(moment, status);
  const rows = findConsequences(owner, (status) => ({
    thing: find("Thing", status),
    location: find("Location", status),
    character: find("Character", status),
    variable: find("Variable", status),
  }));
  return TARGETS.flatMap((target) =>
    rows[target].map((row) => ({ owner, target, row, key: `${ownerName} ${target} ${row.id}` })),
  );
}

/** What is active before a command, for passTurn: a lamp does not burn in the turn in which it is lit */
exports.takeSnapshot = () => {
  const active = findOwners().flatMap((owner) => findActive(owner, TURN));
  return new Set(active.map(({ key }) => key));
};

/**
 * To be called when a turn has passed: applies all the consequences of this moment, whose conditions are all checked before.
 * Those of the things and of the characters apply wherever they are, and those of a location only if the main character is there
 * @param {Set<string>} snapshot - From takeSnapshot
 * @returns {{ texts: string[], refresh: boolean, transitions: TextGroup[], finale: TextGroup|null }|null} `texts` has only what the
 *   player can see. refresh is true if the location must be described again. Null if there is nothing to apply
 */
exports.passTurn = (snapshot) => {
  const hero = story.getMainCharacter();
  const location = hero.getLocation();
  const active = findOwners()
    .filter((owner) => !(owner instanceof Location) || owner === location)
    .flatMap((owner) => findActive(owner, TURN))
    // the main character may have just entered the location, which was already in this status
    .filter(({ key }) => snapshot.has(key));
  if (active.length === 0) return null;

  const owners = new Map(active.map(({ row, owner }) => [row, owner]));
  const byTarget = TARGETS.map((target) => [
    target,
    active.filter((item) => item.target === target).map(({ row }) => row),
  ]);
  const { consequences } = planConsequences(Object.fromEntries(byTarget));

  /** Whether the player can know what a consequence does */
  const isSeen = (row, target) => {
    const owner = owners.get(row);
    // also if the main character has just been moved away from it
    if (owner === location) return true;
    if ([owner, target].some((entity) => entity === hero || entity === hero.getLocation())) return true;
    // the variables are not in a place, unless they are items: what changes them is
    const seen = [owner, ...(target instanceof Variable ? [] : [target])];
    return findNameable(hero).some(({ entity }) => seen.includes(entity));
  };

  const statusId = location.StatusId;
  const { texts, transitions, finale } = applyConsequences({ texts: [], consequences }, isSeen);
  return { texts, transitions, finale, refresh: hero.getLocation() !== location || location.StatusId !== statusId };
};
