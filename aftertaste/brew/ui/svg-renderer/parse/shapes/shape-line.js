const { Shape } = require("./shape");
const { GraphLine } = require("../graphics/graph-line");
const { GraphCoords } = require("../graphics/graph-coords");

exports.ShapeLine = class extends Shape {
  p1;
  p2;

  constructor(svgData, stroke, p1, p2) {
    super(svgData, stroke);
    this.p1 = p1;
    this.p2 = p2;
  }

  *yieldRenderLines() {
    yield new GraphLine(
      new GraphCoords(this.svgData, this.p1.x, this.p1.y),
      new GraphCoords(this.svgData, this.p2.x, this.p2.y),
      this.stroke
    );
  }

  *yieldRenderPoints(points) {
    // NOP
  }
};
