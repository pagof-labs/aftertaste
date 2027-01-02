// The version of what is in story.json and in the saved games. It changes when the older files cannot be read any more
const FILE_FORMAT = 2;

class StorySaveInfo {
  /**
   * @param {import("./story-descriptor").StoryDescriptor} descriptor - The story descriptor
   * @param {string|number|null} introId - The intro ID
   * @param {Object} stats - Story statistics object
   * @param {Object} db - The ADB database dump
   * @param {string} mainCharacterName - The main character name
   * @param {Object<string, boolean>} [folderExpansion] - Whether the folders of the builder are expanded, by path
   * @param {Object<number, Object>} [locationPositions] - Where the locations are on the map of the builder, by id
   * @param {{ left?: string, center?: string, right?: string }} [statusLine] - The texts which are always visible in the game
   * @param {{ turns?: Object[], chance?: Object[] }} [automaticWords] - The words of the automatic variables
   * @param {number} [chanceMax] - The maximum of the automatic variable `chance`, if it is not the default one
   * @param {Object} [style] - The font, the colors and the images of the game: see story-style.js
   */
  constructor(
    descriptor,
    introId,
    stats,
    db,
    mainCharacterName,
    folderExpansion,
    locationPositions,
    statusLine,
    automaticWords,
    chanceMax,
    style
  ) {
    this.descriptor = descriptor;
    this.introId = introId;
    this.stats = stats;
    this.db = db;
    this.mainCharacterName = mainCharacterName;
    this.folderExpansion = folderExpansion;
    this.locationPositions = locationPositions;
    this.statusLine = statusLine;
    this.automaticWords = automaticWords;
    this.chanceMax = chanceMax;
    this.style = style;
  }

  /**
   * Serialize to JSON-compatible object
   * @returns {Object} JSON-serializable object
   */
  toJSON() {
    return {
      format: FILE_FORMAT,
      descriptor: this.descriptor,
      introId: this.introId,
      stats: this.stats,
      db: this.db,
      mainCharacterName: this.mainCharacterName,
      // optional: JSON omits them if they are undefined
      folderExpansion: this.folderExpansion,
      locationPositions: this.locationPositions,
      statusLine: this.statusLine,
      automaticWords: this.automaticWords,
      chanceMax: this.chanceMax,
      style: this.style,
    };
  }

  /**
   * Create StorySaveInfo from JSON data
   * @param {Object} json - JSON object containing save info
   * @returns {StorySaveInfo} New StorySaveInfo instance
   */
  static fromJSON(json) {
    return new StorySaveInfo(
      json.descriptor,
      json.introId,
      json.stats,
      json.db,
      json.mainCharacterName,
      json.folderExpansion,
      json.locationPositions,
      json.statusLine,
      json.automaticWords,
      json.chanceMax,
      json.style
    );
  }
}

module.exports = { FILE_FORMAT, StorySaveInfo };

