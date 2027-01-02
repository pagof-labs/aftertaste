// The images of the location statuses are named after the location and the status, and their extension is the type of the file.
// Shared by the worker and the page

const MIME_TYPES = Object.freeze({
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
});

const IMAGE_EXTENSIONS = Object.freeze(Object.keys(MIME_TYPES));

/** @returns {string} Lowercase, or "" if there is none */
const getExtension = (path) => path.match(/\.([^./]+)$/)?.[1].toLowerCase() ?? "";

/** @returns {string|null} Null if it is not the path of an image */
const getMimeType = (path) => {
  const extension = getExtension(path);
  return Object.hasOwn(MIME_TYPES, extension) ? MIME_TYPES[extension] : null;
};

/** @returns {string|null} The extension for the contents of a data URL, or null if they are not an image which can be used */
const getDataUrlExtension = (dataUrl) => {
  const mimeType = dataUrl.match(/^data:([^;,]+)/)?.[1];
  return IMAGE_EXTENSIONS.find((extension) => MIME_TYPES[extension] === mimeType) ?? null;
};

/**
 * The name of the image of a location status, without its extension
 * @param {string} [locationName]
 * @param {string} [statusLabel]
 * @returns {string|null} Null if the location has no name or the status has no label
 */
const getStatusImageName = (locationName, statusLabel) =>
  locationName && statusLabel ? `${locationName}-${statusLabel}` : null;

exports.MIME_TYPES = MIME_TYPES;
exports.IMAGE_EXTENSIONS = IMAGE_EXTENSIONS;
exports.getExtension = getExtension;
exports.getMimeType = getMimeType;
exports.getDataUrlExtension = getDataUrlExtension;
exports.getStatusImageName = getStatusImageName;
