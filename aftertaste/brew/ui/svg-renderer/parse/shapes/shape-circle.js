const { GraphCoords } = require("../graphics/graph-coords");
const { GraphLine } = require("../graphics/graph-line");
const { Shape } = require("./shape");

const LINES_PER_RADIUS_PIXEL = 2;
exports.ShapeCircle = class extends Shape {
  center;
  r;

  constructor(svgData, stroke, center, r) {
    super(svgData, stroke);
    this.center = center;
    this.r = r;
  }

  *yieldRenderLines() {
    let nLines = Math.round(this.r * LINES_PER_RADIUS_PIXEL);
    for (let i = 0; i < nLines; i++) {
      let x1 = this.center.x - this.r * Math.cos((2 * Math.PI * i) / nLines);
      let y1 = this.center.y - this.r * Math.sin((2 * Math.PI * i) / nLines);
      let x2 = this.center.x - this.r * Math.cos((2 * Math.PI * (i + 1)) / nLines);
      let y2 = this.center.y - this.r * Math.sin((2 * Math.PI * (i + 1)) / nLines);
      yield new GraphLine(new GraphCoords(this.svgData, x1, y1), new GraphCoords(this.svgData, x2, y2), this.stroke);
    }
  }
};
