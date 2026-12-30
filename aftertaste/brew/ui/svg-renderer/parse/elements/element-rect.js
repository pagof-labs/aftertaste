const { ShapePolygon } = require("../shapes/shape-polygon");
const { Element, parseNumber } = require("./element");
const { Point } = require("./point");
const { Transform } = require("./transform");

const LINES_PER_CORNER = 4;

exports.ElementRect = class extends Element {
  points = [];

  constructor(data) {
    super();
    this.init(data);
    this.stroke ??= "none"; // usually it is only a background
    this.parseAttributes(data.attributes);
  }

  parseAttributes(attributes) {
    const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => parseNumber(attributes[name]));
    if (width <= 0 || height <= 0) return;

    // a missing radius is the same as the other one
    const rx = Math.min(Math.max(parseNumber(attributes.rx ?? attributes.ry), 0), width / 2);
    const ry = Math.min(Math.max(parseNumber(attributes.ry ?? attributes.rx), 0), height / 2);
    if (rx == 0 || ry == 0) {
      this.points = [
        new Point(x, y),
        new Point(x + width, y),
        new Point(x + width, y + height),
        new Point(x, y + height),
      ];
      return;
    }

    const corners = [
      [x + rx, y + ry],
      [x + width - rx, y + ry],
      [x + width - rx, y + height - ry],
      [x + rx, y + height - ry],
    ];
    corners.forEach(([cx, cy], corner) => {
      for (let i = 0; i <= LINES_PER_CORNER; i++) {
        const angle = Math.PI + (Math.PI / 2) * (corner + i / LINES_PER_CORNER);
        this.points.push(new Point(cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)));
      }
    });
  }

  toShape(svgData) {
    const t = this.getTransform() ?? Transform.identity();
    return new ShapePolygon(
      svgData,
      this.stroke,
      this.points.map((p) => t.apply(p))
    );
  }
};
