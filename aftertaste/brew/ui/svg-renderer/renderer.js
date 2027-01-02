const { ClipMask } = require("./clip-mask");
const { getLinePixels } = require("./line-pixels");
const { parseSVG } = require("./parse/parser");

class RasterRenderer {
  svgData;
  putPixel;
  lineColor;
  masks = new Map();

  constructor(svgData, putPixel, lineColor) {
    this.svgData = svgData;
    this.putPixel = putPixel;
    this.lineColor = lineColor;
  }

  async render() {
    // console.time("render");
    for (let e of this.svgData.elements) {
      if (e.stroke == "none") continue;
      let shape = e.toShape(this.svgData);
      if (shape) {
        const masks = this.getMasks(e);
        for (let l of shape.renderLines()) {
          await this.drawLine(l.p1.x, l.p1.y, l.p2.x, l.p2.y, l.stroke, masks);
        }
      }
    }
    // console.timeEnd("render");
  }

  /** The black lines are made to be seen on white: they have the color which the theme of the story gives them */
  colorMap(color) {
    return color == "#000000" ? this.lineColor : color;
  }

  /** The masks of the clip paths of an element. Its siblings can have the same ones */
  getMasks(element) {
    return element.clips.map((clip) => {
      if (!this.masks.has(clip)) this.masks.set(clip, new ClipMask(this.svgData, clip));
      return this.masks.get(clip);
    });
  }

  async drawLine(x1, y1, x2, y2, color, masks) {
    for (const [x, y] of getLinePixels(x1, y1, x2, y2)) {
      if (masks.every((mask) => mask.has(x, y))) await this.putPixel(x, y, this.colorMap(color));
    }
  }
}

/** @param {string} [lineColor] - Instead of black */
exports.rasterize = async (imgFile, putPixel, lineColor = "#d0d0d0") => {
  let svgData = await parseSVG(imgFile);
  let renderer = new RasterRenderer(svgData, putPixel, lineColor);
  await renderer.render();
};
