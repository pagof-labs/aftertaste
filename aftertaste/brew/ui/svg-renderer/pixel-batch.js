const { delay } = require("../../engine/utils/utils");

const PIXELS_PER_MS = 1.25;
const FRAME_MS = 16;
const MAX_PIXELS = 5000;

/**
 * Collects the pixels of a picture and sends them together, because each message has a cost.
 * If the drawing is animated, its speed depends on the time which has passed: a timer can last much longer than asked.
 */
class PixelBatch {
  pixels = [];
  count = 0;
  startTime = performance.now();

  /**
   * @param {(pixels: Array<[number, number, string]>) => void} send
   * @param {boolean} isAnimated
   */
  constructor(send, isAnimated) {
    this.send = send;
    this.isAnimated = isAnimated;
  }

  async put(x, y, color) {
    this.pixels.push([x, y, color]);
    this.count++;
    if (!this.isAnimated) {
      if (this.pixels.length >= MAX_PIXELS) this.flush();
    } else if (this.count > this.allowed()) {
      this.flush();
      await delay(FRAME_MS);
    }
  }

  /** How many pixels can be visible by now */
  allowed() {
    return (performance.now() - this.startTime + FRAME_MS) * PIXELS_PER_MS;
  }

  flush() {
    if (this.pixels.length > 0) this.send(this.pixels);
    this.pixels = [];
  }
}

exports.PixelBatch = PixelBatch;
