const JSZip = require("jszip");
const { mainLog, LogLevel } = require("../../brew/engine/utils/log");
const { FILE_FORMAT, StorySaveInfo } = require("../../brew/engine/game/story-save-info");

const getFormatError = (format) =>
  format > FILE_FORMAT ? "This story needs a newer version of Aftertaste" : "This story is in an old format";

// Loads a story saved by the builder, and opens it in a view. If it fails, the story loaded before stays as it was
async function loadUnifiedZip(data, view, services) {
    // Unzip data using jszip
    const zip = new JSZip();
    const zipContent = await zip.loadAsync(data);
    const fileNames = Object.keys(zipContent.files);
    
    if (fileNames.length === 0) {
      throw new Error("ZIP file is empty");
    }
    
    // Extract root-level folders (paths that end with '/')
    const rootFolders = fileNames
      .filter(path => path.endsWith('/'))
      .map(path => path.split('/')[0])
      .filter((folder, index, self) => self.indexOf(folder) === index); // unique folders
    
    // Validate: exactly one root folder exists
    if (rootFolders.length === 0) {
      throw new Error("ZIP file must contain exactly one root folder");
    }
    if (rootFolders.length > 1) {
      throw new Error(`ZIP file contains multiple root folders: ${rootFolders.join(", ")}. Only one root folder is allowed.`);
    }
    
    const rootFolder = rootFolders[0];
    
    const isMissing = (path) => !zipContent.files[path] || zipContent.files[path].dir;
    if (isMissing(`${rootFolder}/adb.type`)) {
      throw new Error(
        isMissing(`${rootFolder}/can.type`)
          ? `ZIP file must contain '${rootFolder}/adb.type'`
          : "YAML stories are no longer supported"
      );
    }

    // Extract story.json from root folder
    const storyJsonPath = `${rootFolder}/story.json`;
    const storyJsonFile = zipContent.files[storyJsonPath];
    
    if (!storyJsonFile || storyJsonFile.dir) {
      throw new Error(`ADB format ZIP must contain '${storyJsonPath}' in the root folder`);
    }
    
    const content = await storyJsonFile.async("string");
    
    let saveInfo;
    try {
      let parsed = JSON.parse(content);
      
      // Handle legacy format: if it's wrapped in arrays, unwrap it
      // Old format: [[{...StorySaveInfo...}]]
      // New format: {...StorySaveInfo...}
      while (Array.isArray(parsed) && parsed.length > 0) {
        parsed = parsed[0];
      }
      
      // Check if this is a StorySaveInfo object
      // Required fields: descriptor, stats, db
      // Optional fields: introId (can be null/undefined)
      const hasRequiredFields = parsed && 
                                typeof parsed === "object" &&
                                parsed.descriptor && 
                                parsed.stats !== undefined && 
                                parsed.db !== undefined;
      
      if (hasRequiredFields) {
        if (parsed.format !== FILE_FORMAT) throw new Error(getFormatError(parsed.format));
        saveInfo = StorySaveInfo.fromJSON(parsed);
      } else {
        // Log what we actually got for debugging
        const missingFields = [];
        if (!parsed) missingFields.push("parsed object is null/undefined");
        else if (typeof parsed !== "object") missingFields.push(`parsed is not an object (got ${typeof parsed})`);
        else {
          if (!parsed.descriptor) missingFields.push("descriptor");
          if (parsed.stats === undefined) missingFields.push("stats");
          if (parsed.db === undefined) missingFields.push("db");
        }
        
        mainLog(LogLevel.ERROR, `ADB file validation failed. Missing fields: ${missingFields.join(", ")}`);
        
        throw new Error(`ADB file does not contain a valid StorySaveInfo. Missing: ${missingFields.join(", ")}`);
      }
    } catch (e) {
      // If it's already our custom error, re-throw it
      if (e.message.includes("ADB file does not contain") || e.message.startsWith("This story")) {
        throw e;
      }
      // Otherwise, wrap JSON parse errors
      throw new Error(`Failed to parse ADB file: ${e.message}`);
    }
    
    // as text, because the game will change saveInfo
    const json = JSON.stringify(saveInfo);
    await services.game.load(saveInfo, { json, zip: data, rootFolder }, view);
}

exports.loadUnifiedZip = loadUnifiedZip;
