const { Shape } = require("./shape");
const { GraphLine } = require("../graphics/graph-line");
const { GraphCoords } = require("../graphics/graph-coords");

exports.ShapePolyline = class extends Shape {
  points = [];

  constructor(svgData, stroke, points) {
    super(svgData, stroke);
    this.points.push(...points);
  }

  *yieldRenderLines() {
    let n = this.points.length;
    for (let i = 0; i < n - 1; i++) {
      yield new GraphLine(
        new GraphCoords(this.svgData, this.points[i].x, this.points[i].y),
        new GraphCoords(this.svgData, this.points[i + 1].x, this.points[i + 1].y),
        this.stroke
      );
    }
  }

  *yieldClosingLines() {
    if (this.points.length == 0) return;
    const [first, last] = [this.points[0], this.points.at(-1)];
    yield new GraphLine(
      new GraphCoords(this.svgData, last.x, last.y),
      new GraphCoords(this.svgData, first.x, first.y),
      this.stroke
    );
  }

  *yieldRenderPoints(points) {
    // NOP
  }
};
