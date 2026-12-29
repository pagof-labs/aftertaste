const { Point } = require("./point");
const { Transform } = require("./transform");

exports.addStartEnd = (group) => {
  group.start = function (n) {
    return this.indices[n][0];
  };

  group.end = function (n) {
    return this.indices[n][1];
  };
};

exports.addPushLog = (point) => {
  point.push_ = point.push;

  point.push = function (item) {
    this.push_(item);
  };
};

/** A missing or invalid attribute is 0, as in the browsers */
exports.parseNumber = (value) => {
  const number = parseFloat(value);
  return Number.isFinite(number) ? number : 0;
};

/** The points of a polyline or polygon: "1,2 3,4" */
exports.parsePoints = (value) => {
  const numbers = (value?.match(/[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/gi) ?? []).map(Number);
  const points = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) points.push(new Point(numbers[i], numbers[i + 1]));
  return points;
};

exports.Element = class {
  transform;
  parent;
  stroke;

  constructor(data = {}) {
    this.init(data);
  }

  init(data) {
    if (data.hasOwnProperty("attributes") && data.hasOwnProperty("parent")) {
      this.parent = data.parent;
      this.parseTransform(data.attributes);
      if (data.attributes.style) {
        this.parseStyle(data.attributes);
      } else if (data.attributes.stroke) {
        this.stroke = data.attributes.stroke;
      }
    } else if (data.hasOwnProperty("transform")) {
      this.transform = data.transform;
    }
  }

  parseStyle(attributes) {
    if (attributes.style) {
      let style = attributes.style.trim();
      let parts = style.split(";");
      for (let part of parts) {
        let [key, value] = part.split(":");
        if (key.trim() == "stroke") {
          this.stroke = value.trim();
        }
      }
    }
  }

  parseTransform(attributes) {
    let transformAttribute = attributes.transform ? attributes.transform.trim() : null;
    if (transformAttribute) {
      this.transform = Transform.fromAttribute(transformAttribute);
    }
  }

  getTransform() {
    let result = this.transform;
    if (this.parent) {
      if (this.transform) {
        result = this.parent.getTransform().compose(this.transform);
      } else {
        result = this.parent.getTransform();
      }
    }
    return result;
  }

  toShape(svgData) {
    throw new Error("must override toShape()");
  }
};
