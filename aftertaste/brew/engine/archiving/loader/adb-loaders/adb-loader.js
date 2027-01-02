const { mainLog, LogLevel } = require("../../../utils/log");
const storyFiles = require("../../story-files");
const { StorySaveInfo } = require("../../../game/story-save-info");
const { ADB } = require("../../../../../adb/adb");
const story = require("../../../game/story");
const { StoryDescriptor, StoryRefId } = require("../../../game/story-descriptor");
const { i18n, DEFAULT_LOCALE } = require("../../../../../core/i18n");
const { deltas } = require("../../../../../core/deltas");
const { checkMoment, consequenceTypes } = require("../../../adb/consequence-types");
const { checkMovement } = require("../../../adb/movement");
const { checkRules } = require("../../../adb/rule-types");
const { normalizeChanceMax } = require("../../../utils/random-numbers");
const { normalizeStatusLine } = require("../../../utils/status-line");
const { normalizeStyle } = require("../../../utils/story-style");
const { SCORE_VARIABLES, isSameVariable } = require("../../../utils/variable-names");
const { getWordsError, normalizeAutomaticWords } = require("../../../utils/variable-words");

class AdbLoader {
  constructor() {
    this.name = "AdbLoader";
  }

  /**
   * Loads all entities from an ADB file. If it fails, the story loaded before stays as it was
   * @param {StorySaveInfo} saveInfo - Its entities are used as they are, and the game changes them
   */
  load(saveInfo) {
    const previousData = ADB._d;
    const previousStory = { ...story };

    try {
      // Extract the db property which contains the whole ADB database dump
      const dbData = saveInfo.db;
      
      // The other tables may be missing, if the file is older than them
      for (const table of ["Location", "Character"]) {
        if (!dbData.tables?.[table]) throw new Error(`The story has no "${table}" table`);
      }
      
      // Replace current ADB data with the loaded db data
      // ADB._d is the internal data structure that contains all tables
      ADB._d = dbData;
      ADB.addMissingTables();
      
      // Rehydrate plain JSON objects into proper entity class instances
      // This ensures all prototype methods (like getTexts, getLocation, etc.) are available
      this._rehydrateEntities();
      ADB.rebuildIndexes();
      this._checkRules();
      this._normalizeConsequences();
      this._addScoreVariables();
      
      // Ensure EntityFolder instances exist for all folder paths used by folderable entities
      this._ensureEntityFolders();
      
      // Initialize the story object from StorySaveInfo (similar to what story-loader does)
      // The stats start from zero: those in the older files are of the builder
      story.clear();
      
      // Create StoryDescriptor from the descriptor data in StorySaveInfo
      const descriptorData = saveInfo.descriptor;
      if (!descriptorData?.refId) throw new Error("The story has no artifact id");
      story.descriptor = new StoryDescriptor(
        new StoryRefId(descriptorData.refId.artifactId, descriptorData.refId.saveVersion),
        descriptorData.version || "1.0.0",
        descriptorData.title || "Untitled Story",
        descriptorData.subtitle || "",
        descriptorData.author || "Unknown",
        descriptorData.locale
      );
      
      // Optional: a wrong value is the same as a missing one
      story.folderExpansion = Object.fromEntries(
        Object.entries(saveInfo.folderExpansion ?? {}).filter(([, isExpanded]) => typeof isExpanded === "boolean")
      );
      story.locationPositions = Object.fromEntries(
        Object.entries(saveInfo.locationPositions ?? {}).filter(([, position]) =>
          [position?.x, position?.y, position?.layer].every(Number.isInteger)
        )
      );
      story.statusLine = normalizeStatusLine(saveInfo.statusLine);
      story.automaticWords = normalizeAutomaticWords(saveInfo.automaticWords);
      story.chanceMax = normalizeChanceMax(saveInfo.chanceMax);
      story.style = normalizeStyle(saveInfo.style);
      // the texts before the first command can show it too
      story.rollChance();
      
      // Set introId if present
      if (saveInfo.introId != null) {
        story.introId = saveInfo.introId;
        // Load intro texts from TextGroup if available
        const { TextGroup } = require("../../../adb/entities/text-group");
        const group = TextGroup.findById(saveInfo.introId);
        if (group) {
          story.intro = group.getTexts().map((item) => item.text);
        }
      }
      
      // Restore main character name
      if (saveInfo.mainCharacterName) {
        story.mainCharacterName = saveInfo.mainCharacterName;
      } else {
        // Fallback: try to identify the main character from loaded data
        // This handles old ADB files that don't have mainCharacterName saved
        const { Character } = require("../../../adb/entities/character");
        const allCharacters = Character.findAll();
        if (allCharacters.length === 1) {
          // Only one character - must be the main character
          story.mainCharacterName = allCharacters[0].name;
        } else if (allCharacters.length > 1) {
          // Multiple characters - try to find one that's not visible (main character is often not visible)
          const nonVisibleCharacters = allCharacters.filter(c => !c.visible);
          if (nonVisibleCharacters.length === 1) {
            story.mainCharacterName = nonVisibleCharacters[0].name;
          } else {
            // Last resort: use the first character and log a warning
            story.mainCharacterName = allCharacters[0].name;
            mainLog(LogLevel.WARNING, `ADB file missing mainCharacterName. Using first character '${story.mainCharacterName}' as fallback. Multiple characters found: ${allCharacters.map(c => c.name).join(', ')}`);
          }
        } else {
          mainLog(LogLevel.ERROR, "ADB file missing mainCharacterName and no characters found in database");
        }
      }
      
      // Set locale
      story.locale = story.descriptor?.locale || DEFAULT_LOCALE;
      i18n.combinedLocale = story.locale;
      
    } catch (error) {
      ADB._d = previousData;
      Object.assign(story, previousStory);
      throw error;
    }
  }

  /**
   * Rehydrates plain JSON objects into proper entity class instances
   * This ensures all prototype methods (like getTexts, getLocation, etc.) are available
   */
  _rehydrateEntities() {
    const { getEntityRepo } = require("../../../adb/aftertaste-adb");
    const { ADB_ID } = require("../../../../../adb/adb");
    
    if (!ADB._d || !ADB._d.tables) {
      mainLog(LogLevel.WARNING, "ADB._d.tables is not available for rehydration");
      return;
    }
    
    for (const tableName in ADB._d.tables) {
      const table = ADB._d.tables[tableName];
      
      if (!table || !table.by) {
        continue;
      }
      
      // Get the EntityClass for this table
      const EntityClass = getEntityRepo(tableName);
      
      if (!EntityClass) {
        // Skip if entity class not found (e.g., system tables or unknown tables)
        continue;
      }
      
      // Get all rows from the by[ADB_ID] index
      const rowsById = table.by[ADB_ID];
      if (!rowsById) {
        // Empty table, skip
        continue;
      }
      
      // Rehydrate all rows: create instances and copy properties
      const rehydratedRows = {};
      for (const id in rowsById) {
        const plainRow = rowsById[id];
        if (!plainRow) {
          continue;
        }
        
        // Create new instance of the EntityClass
        const instance = new EntityClass();
        
        // Copy all properties from the plain object to the instance
        for (const key in plainRow) {
          if (plainRow.hasOwnProperty(key)) {
            instance[key] = plainRow[key];
          }
        }
        
        rehydratedRows[id] = instance;
      }
      
      // Replace the by[ADB_ID] index with rehydrated instances
      table.by[ADB_ID] = rehydratedRows;
    }
  }

  /**
   * Ensures EntityFolder instances exist for all folder paths used by folderable entities
   * 
   * This method is called after _rehydrateEntities() which loads all EntityFolder entities
   * from saved data. findOrCreateByPath() will:
   * 1. Normalize the path (remove leading/trailing slashes, normalize multiple slashes)
   * 2. Check if an EntityFolder with the normalized path already exists (from saved data)
   * 3. Return the existing EntityFolder if found, or create a new one if not
   * 
   * This ensures that:
   * - Saved EntityFolder entities are preserved (not duplicated)
   * - Missing EntityFolder entities are created for any folder paths in use
   * - Path normalization is consistent across all EntityFolder instances
   */
  _ensureEntityFolders() {
    const { getEntityRepo } = require("../../../adb/aftertaste-adb");
    const { EntityFolder } = require("../../../adb/entities/entity-folder");
    
    // List of folderable entity types
    const folderableEntityTypes = ['Location', 'Thing', 'Character'];
    
    for (const entityType of folderableEntityTypes) {
      const EntityClass = getEntityRepo(entityType);
      if (!EntityClass) {
        continue;
      }
      
      // Get all entities of this type
      const allEntities = EntityClass.findAll();
      
      // Collect unique folder paths
      const folderPaths = new Set();
      for (const entity of allEntities) {
        if (entity.folder && entity.folder.trim() !== "") {
          folderPaths.add(entity.folder);
        }
      }
      
      // Create EntityFolder for each unique path
      // findOrCreateByPath() handles normalization and duplicate checking,
      // so saved EntityFolder entities will be reused rather than duplicated
      for (const folderPath of folderPaths) {
        EntityFolder.findOrCreateByPath(folderPath);
      }
    }
  }

  /** A story of a newer version can have conditions which this one would ignore: it is refused instead */
  _checkRules() {
    const { getEntityRepo } = require("../../../adb/aftertaste-adb");
    for (const { entityName, target, isTimed } of consequenceTypes) {
      for (const row of getEntityRepo(entityName).findAll()) {
        checkRules(target, row);
        if (isTimed) {
          checkMoment(row);
          checkMovement(row);
        }
      }
    }
    for (const { name, words } of getEntityRepo("Variable").findAll()) {
      const error = getWordsError(words);
      if (error) throw new Error(`Variable "${name}": ${error}`);
    }
  }

  /**
   * Older files store afterVisibility = false, instead of null, for actions which only give a feedback.
   * These are recognizable because they "change" the status to the same one: without this fix they would
   * make their target invisible.
   */
  _normalizeConsequences() {
    const { getEntityRepo } = require("../../../adb/aftertaste-adb");

    for (const { entityName } of consequenceTypes) {
      for (const row of getEntityRepo(entityName).findAll()) {
        // here the same status is a real change
        if (row.anyStatus) continue;
        if (row.afterVisibility === false && row.AfterStatusId != null && row.AfterStatusId === row.BeforeStatusId) {
          row.afterVisibility = null;
        }
      }
    }
  }

  /** All the stories have the variables of the score, also the new ones and those saved before these were predefined */
  _addScoreVariables() {
    const { Variable } = require("../../../adb/entities/variable");
    for (const name of Object.values(SCORE_VARIABLES)) {
      if (Variable.findAll().some((variable) => isSameVariable(variable.name, name))) continue;
      // not with create(), which would record a change of the game: the saved games must not have the initial value
      ADB.insert("Variable", Object.assign(new Variable(), { name, value: 0, words: null, builder_notes: null }));
    }
  }

  /** Brings the open story back to its initial state, by loading it again */
  reset() {
    this.load(StorySaveInfo.fromJSON(JSON.parse(storyFiles.get().json)));
    // otherwise a game saved from now on would contain the changes of the previous one
    deltas.clear();
  }
}

module.exports = new AdbLoader();
