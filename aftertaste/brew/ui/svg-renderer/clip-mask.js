const { getLinePixels } = require("./line-pixels");
const { ScreenSettings } = require("./parse/graphics/screen-settings");

const { LX: WIDTH, LY: HEIGHT } = ScreenSettings;

const isOnScreen = (x, y) => x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT;

/** The pixels of the screen where a clip path lets draw: those inside any of its shapes, or on their outlines */
class ClipMask {
  pixels = new Uint8Array(WIDTH * HEIGHT);

  /** @param {object[]} elements - The shapes of the clip path */
  constructor(svgData, elements) {
    for (const element of elements) {
      const shape = element.toShape(svgData);
      if (shape) this.addShape(shape, element.clipRule == "evenodd");
    }
  }

  addShape(shape, isEvenOdd) {
    // how much the winding number changes at each pixel, going from left to right
    const changes = new Int32Array((WIDTH + 1) * HEIGHT);
    const lines = shape.renderLines();
    for (const { p1, p2 } of [...lines, ...shape.yieldClosingLines()]) {
      if (![p1.x, p1.y, p2.x, p2.y].every(Number.isFinite)) continue;
      const [top, bottom] = p1.y < p2.y ? [p1, p2] : [p2, p1];
      const direction = isEvenOdd || p1.y < p2.y ? 1 : -1;
      const end = Math.min(Math.ceil(bottom.y), HEIGHT);
      for (let y = Math.max(Math.ceil(top.y), 0); y < end; y++) {
        const x = top.x + ((bottom.x - top.x) * (y - top.y)) / (bottom.y - top.y);
        changes[y * (WIDTH + 1) + Math.min(Math.max(Math.ceil(x), 0), WIDTH)] += direction;
      }
    }

    for (let y = 0; y < HEIGHT; y++) {
      let winding = 0;
      for (let x = 0; x < WIDTH; x++) {
        winding += changes[y * (WIDTH + 1) + x];
        if (isEvenOdd ? winding % 2 : winding) this.pixels[y * WIDTH + x] = 1;
      }
    }

    for (const { p1, p2 } of lines) {
      for (const [x, y] of getLinePixels(p1.x, p1.y, p2.x, p2.y)) {
        if (isOnScreen(x, y)) this.pixels[y * WIDTH + x] = 1;
      }
    }
  }

  has(x, y) {
    return isOnScreen(x, y) && this.pixels[y * WIDTH + x] == 1;
  }
}

exports.ClipMask = ClipMask;
