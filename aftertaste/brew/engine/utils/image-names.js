/**
 * The file name of the image of a location status, used by the game and by the builder
 * @param {string} [locationName]
 * @param {string} [statusLabel]
 * @returns {string|null} Null if the location has no name or the status has no label
 */
exports.getStatusImageName = (locationName, statusLabel) =>
  locationName && statusLabel ? `${locationName}-${statusLabel}.svg` : null;
