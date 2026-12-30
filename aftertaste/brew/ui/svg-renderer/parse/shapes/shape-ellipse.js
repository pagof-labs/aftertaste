const { Point } = require("../elements/point");
const { Transform } = require("../elements/transform");
const { GraphCoords } = require("../graphics/graph-coords");
const { GraphLine } = require("../graphics/graph-line");
const { Shape } = require("./shape");

const LINES_PER_RADIUS_PIXEL = 2;
exports.ShapeEllipse = class extends Shape {
  center;
  rx;
  ry;
  transform;

  constructor(svgData, stroke, center, rx, ry, transform = Transform.identity()) {
    super(svgData, stroke);
    this.center = center;
    this.rx = rx;
    this.ry = ry;
    this.transform = transform;
  }

  /** The radius which decides how many lines are drawn */
  getRadius() {
    return Math.sqrt(this.rx * this.rx + this.ry * this.ry);
  }

  *yieldRenderLines() {
    const nLines = Math.round(this.getRadius() * this.transform.getScale() * LINES_PER_RADIUS_PIXEL);
    const getCoords = (i) => {
      const angle = (2 * Math.PI * i) / nLines;
      const { x, y } = this.transform.apply(
        new Point(this.center.x - this.rx * Math.cos(angle), this.center.y - this.ry * Math.sin(angle))
      );
      return new GraphCoords(this.svgData, x, y);
    };
    for (let i = 0; i < nLines; i++) {
      yield new GraphLine(getCoords(i), getCoords(i + 1), this.stroke);
    }
  }
};
