const JSZip = require("jszip");
const storyFiles = require("../archiving/story-files");
const { getExtension, getMimeType, IMAGE_EXTENSIONS } = require("./image-names");
const { mainLog, LogLevel } = require("./log");

/**
 * Finds an image in the zip of a story
 * @param {JSZip} zip
 * @param {string} rootFolder - Of the zip
 * @param {string} name - Without the extension
 * @returns {JSZip.JSZipObject|null}
 */
function findImageFile(zip, rootFolder, name) {
  for (const extension of IMAGE_EXTENSIONS) {
    const file = zip.file(`${rootFolder}/images/${name}.${extension}`);
    if (file) return file;
  }
  return null;
}

const readDataUrl = async (file) => `data:${getMimeType(file.name)};base64,${await file.async("base64")}`;

/**
 * Finds the images of the open story by name. Returns a list of { path, isSvg, load, loadDataUrl }, where load() reads the file
 * as text.
 * @param {string} name - The name of the image, without its extension
 */
async function findImages(name) {
  try {
    const { zip: data, rootFolder } = storyFiles.get();
    const file = findImageFile(await JSZip.loadAsync(data), rootFolder, name);
    if (!file) return [];
    const isSvg = getExtension(file.name) === "svg";
    return [{ path: file.name, isSvg, load: () => file.async("text"), loadDataUrl: () => readDataUrl(file) }];
  } catch (error) {
    mainLog(LogLevel.ERROR, `Error looking for the image ${name}:`, error);
    return [];
  }
}

exports.findImageFile = findImageFile;
exports.readDataUrl = readDataUrl;
exports.findImages = findImages;
