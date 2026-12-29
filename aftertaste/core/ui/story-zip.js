const JSZip = require("jszip");
const storyFiles = require("../../brew/engine/archiving/story-files");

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

const getImagePath = (name) => `${storyFiles.get().rootFolder}/images/${name.replace(/^images\//, "")}`;

/**
 * Renames and replaces images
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
    const file = zip.file(getImagePath(from));
    // all the images are read before writing any
    if (file) moved.push({ from, to, contents: await file.async("arraybuffer") });
  }
  if (moved.length === 0 && images.length === 0) return;

  for (const { from } of moved) if (!keep.has(from)) zip.remove(getImagePath(from));
  for (const { to, contents } of moved) zip.file(getImagePath(to), contents);
  for (const { name, dataUrl } of images) {
    if (dataUrl) {
      zip.file(getImagePath(name), dataUrl.replace(/^data:image\/[^;]+;base64,/, ""), { base64: true });
    } else {
      zip.remove(getImagePath(name));
    }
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
      .filter((path, file) => !file.dir && path.startsWith(`${root}images/`) && isImage(path))
      .map(async (file) => ({ path: file.name.slice(root.length), contents: await file.async("arraybuffer") }))
  );
}

const MIME_TYPES = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  webp: "image/webp",
};

const getMimeType = (path) => MIME_TYPES[path.split(".").pop().toLowerCase()];
const isImage = (path) => getMimeType(path) != null;

/** @returns {Promise<string|null>} The data URL of the image, or null if there is none with this name */
async function readImage(name) {
  const zip = await JSZip.loadAsync(storyFiles.get().zip);
  const path = getImagePath(name);
  const file = zip.file(path);
  return file ? `data:${getMimeType(path) ?? MIME_TYPES.svg};base64,${await file.async("base64")}` : null;
}

exports.createStoryZip = createStoryZip;
exports.changeImages = changeImages;
exports.readImages = readImages;
exports.readImage = readImage;
