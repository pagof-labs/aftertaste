const { ShapePolyline } = require("../shapes/shape-polyline");
const { Element, parsePoints } = require("./element");

exports.ElementPolyline = class extends Element {
  points = [];

  constructor(data) {
    super();
    if (data.hasOwnProperty("attributes") && data.hasOwnProperty("parent")) {
      this.init(data);
      this.parseAttributes(data.attributes);
    }
  }

  parseAttributes(attributes) {
    this.points = parsePoints(attributes.points);
  }

  toShape(svgData) {
    let shapePoints = this.points;
    let t = this.getTransform();
    if (t) {
      shapePoints = [];
      for (let p of this.points) {
        shapePoints.push(t.apply(p));
      }
    }
    return new ShapePolyline(svgData, this.stroke, shapePoints);
  }
};
