const { ShapeEllipse } = require("./shape-ellipse");

exports.ShapeCircle = class extends ShapeEllipse {
  constructor(svgData, stroke, center, r, transform) {
    super(svgData, stroke, center, r, r, transform);
  }

  getRadius() {
    return this.rx;
  }
};
