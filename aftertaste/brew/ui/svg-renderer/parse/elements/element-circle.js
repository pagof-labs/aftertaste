const { ShapeCircle } = require("../shapes/shape-circle");
const { Element, parseNumber } = require("./element");
const { Point } = require("./point");

exports.ElementCircle = class extends Element {
  center;
  r;

  constructor(data) {
    super();
    if (data.hasOwnProperty("attributes") && data.hasOwnProperty("parent")) {
      this.init(data);
      this.parseAttributes(data.attributes);
    } else if (data.hasOwnProperty("t") && data.hasOwnProperty("center") && data.hasOwnProperty("r")) {
      this.init(data);
      this.center = data.center;
      this.r = data.r;
    }
  }

  parseAttributes(attributes) {
    const cx = attributes.cx ? attributes.cx.trim() : null;
    const cy = attributes.cy ? attributes.cy.trim() : null;
    const r = attributes.r ? attributes.r.trim() : null;
    this.center = new Point(parseNumber(cx), parseNumber(cy));
    this.r = parseNumber(r);
  }

  toShape(svgData) {
    let shapeCenter = this.center;
    let shapeR = this.r;
    let t = this.getTransform();
    if (t) {
      shapeCenter = t.apply(this.center);
      shapeR = t.apply(this.r);
    }
    return new ShapeCircle(svgData, this.stroke, shapeCenter, shapeR);
  }
};
