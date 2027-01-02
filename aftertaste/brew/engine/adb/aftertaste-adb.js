const changeCase = require("change-case-commonjs");
const { describeAmountsIn } = require("./amounts");
const { Character } = require("./entities/character");
const { CharacterCharacterOnCharacter } = require("./entities/character-character-on-character");
const { CharacterCharacterOnLocation } = require("./entities/character-character-on-location");
const { CharacterCharacterOnThing } = require("./entities/character-character-on-thing");
const { CharacterOnCharacter } = require("./entities/character-on-character");
const { CharacterOnLocation } = require("./entities/character-on-location");
const { CharacterOnThing } = require("./entities/character-on-thing");
const { CharacterStatus } = require("./entities/character-status");
const { CharacterStatusPossibility } = require("./entities/character-status-possibility");
const { CharacterThingOnCharacter } = require("./entities/character-thing-on-character");
const { CharacterThingOnLocation } = require("./entities/character-thing-on-location");
const { CharacterThingOnThing } = require("./entities/character-thing-on-thing");
const { CharacterXTextGroup } = require("./entities/character-x-text-group");
const { EntityFolder } = require("./entities/entity-folder");
const { Location } = require("./entities/location");
const { LocationStatus } = require("./entities/location-status");
const { LocationStatusPossibility } = require("./entities/location-status-possibility");
const { LocationXLocation } = require("./entities/location-x-location");
const { Text } = require("./entities/text");
const { TextGroup } = require("./entities/text-group");
const { Thing } = require("./entities/thing");
const { ThingCharacterOnCharacter } = require("./entities/thing-character-on-character");
const { ThingCharacterOnLocation } = require("./entities/thing-character-on-location");
const { ThingCharacterOnThing } = require("./entities/thing-character-on-thing");
const { ThingOnCharacter } = require("./entities/thing-on-character");
const { ThingOnLocation } = require("./entities/thing-on-location");
const { ThingOnThing } = require("./entities/thing-on-thing");
const { ThingThingOnCharacter } = require("./entities/thing-thing-on-character");
const { ThingThingOnLocation } = require("./entities/thing-thing-on-location");
const { ThingThingOnThing } = require("./entities/thing-thing-on-thing");
const { ThingStatus } = require("./entities/thing-status");
const { ThingStatusPossibility } = require("./entities/thing-status-possibility");
const { Variable } = require("./entities/variable");
const { variableConsequences } = require("./entities/variable-consequences");
const { Word } = require("./entities/word");
const {
  receiveConsequences,
  timedConsequences,
  zeroActionConsequences,
} = require("./entities/zero-action-consequences");
const { getDarkDescription } = require("./light");
const { isDark } = require("../game/darkness");
const story = require("../game/story");
const { i18n } = require("../../../core/i18n");
const { mainLog } = require("../utils/log");

const entities = {
  Character: Character,
  CharacterCharacterOnCharacter: CharacterCharacterOnCharacter,
  CharacterCharacterOnLocation: CharacterCharacterOnLocation,
  CharacterCharacterOnThing: CharacterCharacterOnThing,
  CharacterOnCharacter: CharacterOnCharacter,
  CharacterOnLocation: CharacterOnLocation,
  CharacterOnThing: CharacterOnThing,
  CharacterStatus: CharacterStatus,
  CharacterStatusPossibility: CharacterStatusPossibility,
  CharacterThingOnCharacter: CharacterThingOnCharacter,
  CharacterThingOnLocation: CharacterThingOnLocation,
  CharacterThingOnThing: CharacterThingOnThing,
  CharacterXTextGroup: CharacterXTextGroup,
  EntityFolder: EntityFolder,
  LocationXLocation: LocationXLocation,
  Location: Location,
  LocationStatus: LocationStatus,
  LocationStatusPossibility: LocationStatusPossibility,
  Text: Text,
  TextGroup: TextGroup,
  Thing: Thing,
  ThingCharacterOnCharacter: ThingCharacterOnCharacter,
  ThingCharacterOnLocation: ThingCharacterOnLocation,
  ThingCharacterOnThing: ThingCharacterOnThing,
  ThingOnCharacter: ThingOnCharacter,
  ThingOnLocation: ThingOnLocation,
  ThingOnThing: ThingOnThing,
  ThingStatus: ThingStatus,
  ThingStatusPossibility: ThingStatusPossibility,
  ThingThingOnCharacter: ThingThingOnCharacter,
  ThingThingOnLocation: ThingThingOnLocation,
  ThingThingOnThing: ThingThingOnThing,
  Variable: Variable,
  Word: Word,
  ...zeroActionConsequences,
  ...receiveConsequences,
  ...timedConsequences,
  ...variableConsequences,
};

function adbClearAll() {
  for (const entityName in entities) {
    entities[entityName].truncate();
  }
}

function getEntityRepo(entityName) {
  return entities[changeCase.pascalCase(entityName)];
}

exports.adbClearAll = adbClearAll;
exports.getEntityRepo = getEntityRepo;

///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// residual decorations

Character.findAllByLocation = (location, visible = null, takeable = null) => {
  const mainCharacterId = story.getMainCharacter().id;
  const predicate = (item) =>
    item.LocationId == location.id &&
    item.id != mainCharacterId &&
    (visible != null ? item.visible == visible : true) &&
    (takeable != null ? item.takeable == takeable : true);
  return Character.findAllByPredicate(predicate);
};

/** What the player reads in a location. In the dark, nothing says what is there */
Location.prototype.getDescription = function () {
  const status = this.getStatus();
  if (isDark(this)) return getDarkDescription(status, status.getInitialStatus()) ?? i18n.__("dark_location");
  let builder = status.description;
  let charactersHere = Character.findAllByLocation(this, true);
  if (charactersHere.length > 0) {
    for (let character of charactersHere) {
      builder += "\n" + character.getPresence() + i18n.__("is_here") + character.getStatus().brief;
    }
  }
  let thingsHere = Thing.findAllByLocation(this, true, true);
  const amountsHere = describeAmountsIn(this.id);
  if (thingsHere.length > 0 || amountsHere.length > 0) {
    builder += "\n" + i18n.__("you_see", Thing.describeList(thingsHere, amountsHere)) + i18n.__("_fullstop");
  }
  // also of the things which cannot be taken, which are only in the description
  for (const line of Thing.describeContents(Thing.findAllByLocation(this, true))) builder += "\n" + line;
  return builder;
};
