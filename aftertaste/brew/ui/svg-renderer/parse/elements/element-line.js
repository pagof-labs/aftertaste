const { ShapeLine } = require("../shapes/shape-line");
const { Element, parseNumber } = require("./element");
const { Point } = require("./point");

exports.ElementLine = class extends Element {
  p1;
  p2;

  constructor(data) {
    super();
    if (data.hasOwnProperty("attributes") && data.hasOwnProperty("parent")) {
      this.init(data);
      this.parseAttributes(data.attributes);
    } else if (data.hasOwnProperty("t") && data.hasOwnProperty("p1") && data.hasOwnProperty("p2")) {
      this.init(data);
      this.p1 = data.p1;
      this.p2 = data.p2;
    }
  }

  parseAttributes(attributes) {
    let x1 = attributes["x1"] ? attributes["x1"].trim() : null;
    let y1 = attributes["y1"] ? attributes["y1"].trim() : null;
    let x2 = attributes["x2"] ? attributes["x2"].trim() : null;
    let y2 = attributes["y2"] ? attributes["y2"].trim() : null;

    this.p1 = new Point(parseNumber(x1), parseNumber(y1));
    this.p2 = new Point(parseNumber(x2), parseNumber(y2));
  }

  toShape(svgData) {
    let shapeP1 = this.p1;
    let shapeP2 = this.p2;
    let t = this.getTransform();
    if (t) {
      shapeP1 = t.apply(this.p1);
      shapeP2 = t.apply(this.p2);
    }
    return new ShapeLine(svgData, this.stroke, shapeP1, shapeP2);
  }
};
