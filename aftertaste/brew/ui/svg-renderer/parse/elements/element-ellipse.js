const { ShapeEllipse } = require("../shapes/shape-ellipse");
const { Element, parseNumber } = require("./element");
const { Point } = require("./point");

exports.ElementEllipse = class extends Element {
  center;
  rx;
  ry;

  constructor(data) {
    super();
    if (data.hasOwnProperty("attributes") && data.hasOwnProperty("parent")) {
      this.init(data);
      this.parseAttributes(data.attributes);
    } else if (
      data.hasOwnProperty("t") &&
      data.hasOwnProperty("center") &&
      data.hasOwnProperty("rx") &&
      data.hasOwnProperty("ry")
    ) {
      this.init(data);
      this.center = data.center;
      this.rx = data.rx;
      this.ry = data.ry;
    }
  }

  parseAttributes(attributes) {
    const cx = attributes.cx ? attributes.cx.trim() : null;
    const cy = attributes.cy ? attributes.cy.trim() : null;
    const rx = attributes.rx ? attributes.rx.trim() : null;
    const ry = attributes.ry ? attributes.ry.trim() : null;
    this.center = new Point(parseNumber(cx), parseNumber(cy));
    this.rx = parseNumber(rx);
    this.ry = parseNumber(ry);
  }

  toShape(svgData) {
    let shapeCenter = this.center;
    let shapeRx = this.rx;
    let shapeRy = this.ry;
    let t = this.getTransform();
    if (t) {
      shapeCenter = t.apply(this.center);
      shapeRx = t.apply(this.rx);
      shapeRy = t.apply(this.ry);
    }
    return new ShapeEllipse(svgData, this.stroke, shapeCenter, shapeRx, shapeRy);
  }
};
