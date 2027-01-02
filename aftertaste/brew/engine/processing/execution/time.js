const { i18n } = require("../../../../core/i18n");
const { Character } = require("../../adb/entities/character");
const { Location } = require("../../adb/entities/location");
const { Variable } = require("../../adb/entities/variable");
const { variableConsequences } = require("../../adb/entities/variable-consequences");
const { timedConsequences } = require("../../adb/entities/zero-action-consequences");
const { consequenceTypes } = require("../../adb/consequence-types");
const { isDarkHere } = require("../../game/darkness");
const story = require("../../game/story");
const { ucFirst } = require("../../utils/utils");
const { findNameable } = require("../parsing/names");
const { applyConsequences, areConditionsTrue, findConsequences } = require("./actions/consequences");

/**
 * What happens without a command: the consequences of the statuses which have a moment instead of a verb. See MOMENTS of
 * consequence-types.js
 */
const TURN = "turn";
const CHANGE = "change";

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

/** Those of a moment whose conditions are all true. A location has them only while the main character is there */
function findTrue(moment) {
  const location = story.getMainCharacter().getLocation();
  return findOwners()
    .filter((owner) => !(owner instanceof Location) || owner === location)
    .flatMap((owner) => findActive(owner, moment))
    .filter(({ row }) => areConditionsTrue(row));
}

const getKeys = (active) => new Set(active.map(({ key }) => key));

/**
 * The text of a character who arrives in the dark. It is read only if there is a light at the end of the turn, for example because
 * the character turns it on as soon as it arrives
 */
class HiddenArrival {
  constructor(character, text) {
    this.character = character;
    this.text = text;
  }

  getTexts() {
    const { visible, LocationId } = this.character;
    return visible && LocationId === story.getMainCharacter().LocationId && !isDarkHere() ? [this.text] : [];
  }
}

/** Applies some consequences together. Their conditions have been checked before, so none of them changes those of the others */
function applyActive(active) {
  const hero = story.getMainCharacter();
  const location = hero.getLocation();
  const owners = new Map(active.map(({ row, owner }) => [row, owner]));
  const byTarget = TARGETS.map((target) => [
    target,
    active.filter((item) => item.target === target).map(({ row }) => row),
  ]);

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

  /**
   * What the player reads. A character who leaves or arrives is announced also if the author wrote no text, but not in the dark,
   * unless it takes away the light, or there is one at the end of the turn
   */
  const observe = (row, target) => {
    const wasSeen = isSeen(row, target);
    const isOther = target instanceof Character && target !== hero;
    const origin = target.LocationId;
    const wasHere = isOther && target.visible && origin === hero.LocationId;
    const wasDark = isDarkHere();
    const leavingText = wasHere ? (row.afterText ?? ucFirst(i18n.__("character_leaves", target.getReference()))) : null;

    return () => {
      const isNowSeen = wasSeen || isSeen(row, target);
      if (isOther && target.LocationId !== origin) {
        if (wasHere) return wasDark ? { isSeen: isNowSeen, texts: [] } : { isSeen: true, texts: [leavingText] };
        if (target.visible && target.LocationId === hero.LocationId) {
          // introduced as in the description of a location: the player may have never met it
          const arrivalText = row.arrivalText ?? i18n.__("character_arrives", target.getPresence());
          if (isDarkHere()) return { isSeen: isNowSeen, texts: [new HiddenArrival(target, arrivalText)] };
          return { isSeen: true, texts: [arrivalText] };
        }
      }
      // the texts of who wanders or follows are only for when it moves
      if (row.movement) return { isSeen: isNowSeen, texts: [] };
      return { isSeen: isNowSeen, texts: isNowSeen && row.afterText != null ? [row.afterText] : [] };
    };
  };

  const consequences = Object.fromEntries(byTarget);
  return applyConsequences({ texts: [], consequences }, { observe, turn: story.turns });
}

/**
 * To be called before a command, for passTurn
 * @returns {{ turn: Set<string>, change: Set<string> }} What is active, by moment: a lamp does not burn in the turn in which it is
 *   lit. For "change" only if its conditions are true: it happens when they become true
 */
exports.takeSnapshot = () => ({
  turn: getKeys(findOwners().flatMap((owner) => findActive(owner, TURN))),
  change: getKeys(findTrue(CHANGE)),
});

/**
 * To be called when a turn has passed: applies what happens at each turn, and then what happens as soon as its conditions are
 * true, which can make others true. Those of the things and of the characters apply wherever they are, and those of a location
 * only if the main character is there
 * @param {{ turn: Set<string>, change: Set<string> }} snapshot - From takeSnapshot
 * @returns {{ texts: string[], refresh: boolean, transitions: TextGroup[], finale: TextGroup|null }|null} `texts` has only what the
 *   player can see. refresh is true if the location must be described again. Null if nothing happens
 */
exports.passTurn = (snapshot) => {
  const hero = story.getMainCharacter();
  const location = hero.getLocation();
  const statusId = location.StatusId;
  const results = { texts: [], transitions: [], finale: null };
  let hasHappened = false;

  const apply = (active) => {
    if (active.length === 0) return;
    hasHappened = true;
    const { texts, transitions, finale } = applyActive(active);
    results.texts.push(...texts);
    results.transitions.push(...transitions);
    results.finale = finale ?? results.finale;
  };
  const isOver = () => results.finale ?? hero.getStatus().getFinale() ?? hero.getLocation().getStatus().getFinale();

  // the main character may have just entered the location, which was already in this status
  apply(findTrue(TURN).filter(({ key }) => snapshot.turn.has(key)));

  // each one happens once at most, so that two of them cannot make each other true forever
  const happened = new Set();
  let wereTrue = snapshot.change;
  while (!isOver()) {
    const areTrue = findTrue(CHANGE);
    const started = areTrue.filter(({ key }) => !wereTrue.has(key) && !happened.has(key));
    if (started.length === 0) break;
    wereTrue = getKeys(areTrue);
    for (const { key } of started) happened.add(key);
    apply(started);
  }

  if (!hasHappened) return null;
  results.texts = results.texts.flatMap((text) => (text instanceof HiddenArrival ? text.getTexts() : [text]));
  return { ...results, refresh: hero.getLocation() !== location || location.StatusId !== statusId };
};
