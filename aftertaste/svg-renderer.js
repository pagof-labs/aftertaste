// The entry of svg-bundle.js: what draws the SVG images with pixels. It is not in the bundle of the engine, because the
// published games which do not need it do not have it. See brew/ui/svg-renderer/load-renderer.js
const { rasterize } = require("./brew/ui/svg-renderer/renderer");

globalThis.rasterizeSvg = rasterize;
