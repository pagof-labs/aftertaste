const JSZip = require("jszip");
const storyFiles = require("../archiving/story-files");
const { mainLog, LogLevel } = require("./log");

/**
 * Finds the images of the open story by name. Returns a list of { path, load }, where load() reads the file as text.
 * @param {string} fileName - The name of the image, with its extension
 */
exports.findImages = async (fileName) => {
  try {
    const { zip: data, rootFolder } = storyFiles.get();
    const zip = await JSZip.loadAsync(data);
    const file = zip.file(`${rootFolder}/images/${fileName}`);
    return file ? [{ path: file.name, load: () => file.async("text") }] : [];
  } catch (error) {
    mainLog(LogLevel.ERROR, `Error looking for the image ${fileName}:`, error);
    return [];
  }
};
