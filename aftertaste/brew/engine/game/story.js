const { ADB } = require("../../../adb/adb");
const { DEFAULT_LOCALE } = require("../../../core/i18n");
const { deltas } = require("../../../core/deltas");
const { Character } = require("../adb/entities/character");
const { CharacterXTextGroup } = require("../adb/entities/character-x-text-group");
const { Location } = require("../adb/entities/location");
const { Thing } = require("../adb/entities/thing");
const { Variable } = require("../adb/entities/variable");
const { mainLog } = require("../utils/log");
const { DEFAULT_CHANCE_MAX, rollChance } = require("../utils/random-numbers");
const { StorySaveInfo } = require("./story-save-info");

const entityMap = Object.freeze({
  Character: Character,
  CharacterXTextGroup: CharacterXTextGroup,
  Location: Location,
  Thing: Thing,
  Variable: Variable,
});

class StoryStats {
  // number of inputs entered by the player
  enteredInputsNumber;
  // number of actions executed by the main character
  executedActionsNumber;
  // number of distinct locations visited by the player
  distinctLocationsArray;
  // number of locations visited by the player (including revisits)
  visitedLocationsNumber;
  // number of turns passed in play time
  totalPlayTurns;
  // total play time in seconds
  totalPlayTime;
  // time of the last check
  lastCheckTime;

  constructor(stats) {
    if (stats) {
      this.init(stats);
    } else {
      this.clear();
    }
  }

  init(stats) {
    this.enteredInputsNumber = stats.enteredInputsNumber;
    this.executedActionsNumber = stats.executedActionsNumber;
    this.distinctLocationsArray = stats.distinctLocationsArray;
    this.visitedLocationsNumber = stats.visitedLocationsNumber;
    this.totalPlayTurns = stats.totalPlayTurns;
    this.totalPlayTime = stats.totalPlayTime;
    this.lastCheckTime = new Date();
  }

  clear() {
    this.enteredInputsNumber = 0;
    this.executedActionsNumber = 0;
    this.distinctLocationsArray = [];
    this.visitedLocationsNumber = 0;
    this.totalPlayTurns = 0;
    this.totalPlayTime = 0;
    this.lastCheckTime = new Date();
  }

  incInputs() {
    this.enteredInputsNumber++;
  }

  incActions() {
    this.executedActionsNumber++;
    this.totalPlayTurns++;
  }

  addLocation(location) {
    if (!this.distinctLocationsArray.includes(location)) {
      this.distinctLocationsArray.push(location);
    }
    this.visitedLocationsNumber++;
  }

  toJSON() {
    const { lastCheckTime, ...stats } = this;
    return stats;
  }

  updatePlayTime() {
    const now = new Date();
    this.totalPlayTime += (now - this.lastCheckTime) / 1000;
    this.lastCheckTime = now;
  }
}

class Story {
  descriptor;
  introId;
  intro = [];
  skin;
  skinData;
  locale;
  mainCharacterName;
  // Whether the folders of the builder are expanded, by path. Those which are missing are expanded.
  // Replace it, never change it: the copies of the story made to undo a failure share it
  folderExpansion = {};
  // Where the locations are on the map of the builder, by id: see location-layout.js. Replace it, never change it
  locationPositions = {};
  // The texts which are always visible in the game, by part: see status-line.js. Replace it, never change it
  statusLine = {};
  // The words of the automatic variables, by name: see variable-words.js. Replace it, never change it
  automaticWords = {};
  // The font, the colors and the images of the game: see story-style.js. Replace it, never change it
  style = {};
  // The automatic variable: a new number for each command. It is not saved, because loading a game is a command too
  chance = rollChance(DEFAULT_CHANCE_MAX);
  // The maximum of `chance`, which the author can change
  chanceMax = DEFAULT_CHANCE_MAX;
  _stats;

  constructor() {
    this._stats = new StoryStats();
  }

  clear() {
    this.descriptor = null;
    this.introId = null;
    this.locale = DEFAULT_LOCALE;
    this.intro = [];
    this.folderExpansion = {};
    this.locationPositions = {};
    this.statusLine = {};
    this.automaticWords = {};
    this.style = {};
    this.chanceMax = DEFAULT_CHANCE_MAX;
    this._stats = new StoryStats();
  }

  getMainCharacter() {
    return Character.findByName(this.mainCharacterName);
  }

  setSkin(skin, overrides) {
    // this.skin = skin != null ? skin : Skin.CUSTOM
    // this.skinData = this.skin.data
    // if (this.skinData != null)
    // 	this.skinData.applyOverrides(overrides)
    // else
    // 	this.skinData = overrides
  }

  applyDeltas() {
    for (let className in deltas.deltas) {
      for (let name in deltas.deltas[className]) {
        const delta = deltas.deltas[className][name];
        entityMap[className].applyDelta(name, delta);
      }
    }
  }

  // stats ////////////////////////////////////////////////

  get stats() {
    this._stats.updatePlayTime();
    return this._stats.toJSON();
  }

  /** The turns passed. Not from `stats`, which also updates the time */
  get turns() {
    return this._stats.totalPlayTurns;
  }

  rollChance() {
    this.chance = rollChance(this.chanceMax);
  }

  loadStats(stats) {
    this._stats = new StoryStats(stats);
  }

  clearStats() {
    this._stats.clear();
  }

  incInputs() {
    this._stats.incInputs();
  }

  incActions() {
    this._stats.incActions();
  }

  addLocation(location) {
    this._stats.addLocation(location);
  }

  /**
   * The rows which a game can change, by type as in the builder. Not the deltas: they do not have all the memories of a
   * character, and refer to the entities by name
   */
  getGameState() {
    return {
      location: Location.findAll(),
      thing: Thing.findAll(),
      character: Character.findAll(),
      "character-x-text-group": CharacterXTextGroup.findAll(),
      variable: Variable.findAll(),
    };
  }

  // save /////////////////////////////////////////////////

  /** What the builder shows of the story, besides its entities */
  getInfo() {
    const { descriptor, introId, intro, locale, mainCharacterName } = this;
    const { folderExpansion, locationPositions, statusLine, automaticWords, chanceMax, style } = this;
    return {
      descriptor,
      introId,
      intro,
      locale,
      mainCharacterName,
      folderExpansion,
      locationPositions,
      statusLine,
      automaticWords,
      chanceMax,
      style,
    };
  }

  saveInfo() {
    const optional = (node) => (Object.keys(node).length > 0 ? node : undefined);
    return new StorySaveInfo(
      this.descriptor,
      this.introId,
      // the stats belong to a game, not to the story
      new StoryStats().toJSON(),
      ADB.dump(),
      this.mainCharacterName,
      optional(this.folderExpansion),
      optional(this.locationPositions),
      optional(this.statusLine),
      optional(this.automaticWords),
      this.chanceMax === DEFAULT_CHANCE_MAX ? undefined : this.chanceMax,
      optional(this.style)
    );
  }
}

module.exports = new Story();
