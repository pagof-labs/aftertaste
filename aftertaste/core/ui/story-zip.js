const JSZip = require("jszip");
const storyFiles = require("../../brew/engine/archiving/story-files");
const { findImageFile, readDataUrl } = require("../../brew/engine/utils/file-finders");
const { getDataUrlExtension, getExtension, getMimeType } = require("../../brew/engine/utils/image-names");

/**
 * Creates the zip of a story, with one root folder named after its artifact id
 * @param {StorySaveInfo} saveInfo
 * @param {Array<{ path: string, contents: ArrayBuffer }>} [images] - Their paths are relative to the root folder
 * @returns {Promise<ArrayBuffer>}
 */
async function createStoryZip(saveInfo, images = []) {
  const zip = new JSZip();
  const root = saveInfo.descriptor.refId.artifactId;
  zip.file(`${root}/adb.type`, "adb");
  zip.file(`${root}/story.json`, JSON.stringify(saveInfo));
  for (const { path, contents } of images) zip.file(`${root}/${path}`, contents);
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE", compressionOptions: { level: 9 } });
}

// The images of the open story are only in its zip in memory. The handlers which call these functions run one at a
// time (see story-queue.js), so an update cannot overwrite another one

const getImagePath = (name, extension) => `${storyFiles.get().rootFolder}/images/${name}.${extension}`;

/** The image with this name, whatever its type is */
const findImage = (zip, name) => findImageFile(zip, storyFiles.get().rootFolder, name);

/** Nothing must be left with the same name and another extension */
function removeImage(zip, name) {
  for (let file = findImage(zip, name); file; file = findImage(zip, name)) zip.remove(file.name);
}

/**
 * Renames and replaces images. Their names have no extension: it depends on the contents
 * @param {Object} changes
 * @param {Array<{ from: string, to: string }>} changes.moves - They may also swap two names
 * @param {Set<string>} changes.keep - The names which must not be deleted by a move
 * @param {Array<{ name: string, dataUrl: string|null }>} changes.images - Null deletes the image
 */
async function changeImages({ moves, keep, images }) {
  if (moves.length === 0 && images.length === 0) return;
  const files = storyFiles.get();
  const zip = await JSZip.loadAsync(files.zip);

  const moved = [];
  for (const { from, to } of moves) {
    const file = findImage(zip, from);
    // all the images are read before writing any
    if (file) moved.push({ from, path: getImagePath(to, getExtension(file.name)), to, contents: await file.async("arraybuffer") });
  }
  if (moved.length === 0 && images.length === 0) return;

  for (const { from } of moved) if (!keep.has(from)) removeImage(zip, from);
  for (const { to, path, contents } of moved) {
    removeImage(zip, to);
    zip.file(path, contents);
  }
  for (const { name, dataUrl } of images) {
    removeImage(zip, name);
    if (!dataUrl) continue;
    const extension = getDataUrlExtension(dataUrl);
    if (!extension) throw new Error("this type of image cannot be used");
    zip.file(getImagePath(name, extension), dataUrl.replace(/^data:image\/[^;]+;base64,/, ""), { base64: true });
  }
  storyFiles.set({ ...files, zip: await zip.generateAsync({ type: "arraybuffer" }) });
}

/** Reads the images from the zip in memory, for createStoryZip */
async function readImages() {
  const { zip: data, rootFolder } = storyFiles.get();
  const zip = await JSZip.loadAsync(data);
  const root = `${rootFolder}/`;
  return Promise.all(
    zip
      .filter((path, file) => !file.dir && path.startsWith(`${root}images/`) && getMimeType(path))
      .map(async (file) => ({ path: file.name.slice(root.length), contents: await file.async("arraybuffer") }))
  );
}

/**
 * @param {string} name - Without the extension
 * @returns {Promise<string|null>} The data URL of the image, or null if there is none with this name
 */
async function readImage(name) {
  const file = findImage(await JSZip.loadAsync(storyFiles.get().zip), name);
  return file ? readDataUrl(file) : null;
}

/** How many images are not SVG, so they cannot be drawn with pixels */
const countOtherImages = async () => (await readImages()).filter(({ path }) => getExtension(path) !== "svg").length;

exports.createStoryZip = createStoryZip;
exports.changeImages = changeImages;
exports.readImages = readImages;
exports.readImage = readImage;
exports.countOtherImages = countOtherImages;
