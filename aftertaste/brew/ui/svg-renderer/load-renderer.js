/**
 * Loads the renderer the first time that it is needed, from its own bundle next to the one of the worker
 * @returns {typeof import("./renderer").rasterize}
 * @throws If the bundle cannot be loaded. The next call tries again
 */
exports.loadRenderer = () => {
  if (!globalThis.rasterizeSvg) importScripts("svg-bundle.js");
  return globalThis.rasterizeSvg;
};
