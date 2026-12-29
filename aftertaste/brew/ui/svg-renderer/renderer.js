const { parseSVG } = require("./parse/parser");

class RasterRenderer {
  svgData;
  putPixel;

  constructor(svgData, putPixel) {
    this.svgData = svgData;
    this.putPixel = putPixel;
  }

  async render() {
    // console.time("render");
    for (let e of this.svgData.elements) {
      let shape = e.toShape(this.svgData);
      if (shape) {
        for (let l of shape.renderLines()) {
          await this.drawLine(l.p1.x, l.p1.y, l.p2.x, l.p2.y, l.stroke);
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

  async drawLine(x1, y1, x2, y2, color) {
    // e.g. a path with wrong numbers: the loop would never reach the end
    if (![x1, y1, x2, y2].every(Number.isFinite)) return;

    let dx = Math.abs(x2 - x1);
    let dy = Math.abs(y2 - y1);
    let sx = x1 < x2 ? 1 : -1;
    let sy = y1 < y2 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      await this.putPixel(Math.round(x1), Math.round(y1), this.colorMap(color));

      if (Math.abs(x1 - x2) < 1 && Math.abs(y1 - y2) < 1) {
        break;
      }
      let e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x1 += sx;
      }
      if (e2 < dx) {
        err += dx;
        y1 += sy;
      }
    }
  }
}

exports.rasterize = async (imgFile, putPixel) => {
  let svgData = await parseSVG(imgFile);
  let renderer = new RasterRenderer(svgData, putPixel);
  await renderer.render();
};
