const { ClipMask } = require("./clip-mask");
const { getLinePixels } = require("./line-pixels");
const { parseSVG } = require("./parse/parser");

class RasterRenderer {
  svgData;
  putPixel;
  masks = new Map();

  constructor(svgData, putPixel) {
    this.svgData = svgData;
    this.putPixel = putPixel;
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

  colorMap(color) {
    if (color == "#000000") {
      return "#d0d0d0";
    }
    return color;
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

exports.rasterize = async (imgFile, putPixel) => {
  let svgData = await parseSVG(imgFile);
  let renderer = new RasterRenderer(svgData, putPixel);
  await renderer.render();
};
