const { parseNumbers } = require("./numbers");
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
  const numbers = parseNumbers(value);
  const points = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) points.push(new Point(numbers[i], numbers[i + 1]));
  return points;
};

exports.Element = class {
  transform;
  parent;
  stroke;
  clipPath; // the reference to it, e.g. "url(#id)"
  clipRule;
  clips = []; // the shapes of each clip path which applies, also those of the parents

  constructor(data = {}) {
    this.init(data);
  }

  init(data) {
    if (data.hasOwnProperty("attributes") && data.hasOwnProperty("parent")) {
      this.parent = data.parent;
      this.parseTransform(data.attributes);
      this.stroke = data.attributes.stroke?.trim();
      this.clipPath = data.attributes["clip-path"];
      this.clipRule = data.attributes["clip-rule"]?.trim();
      this.parseStyle(data.attributes);
      if (!this.stroke || this.stroke == "inherit") this.stroke = this.parent?.stroke;
      if (!this.clipRule || this.clipRule == "inherit") this.clipRule = this.parent?.clipRule;
      this.clips = this.parent?.clips ?? [];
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
        if (key.trim() == "stroke" && value) {
          this.stroke = value.trim();
        } else if (key.trim() == "clip-path" && value) {
          this.clipPath = value.trim();
        } else if (key.trim() == "clip-rule" && value) {
          this.clipRule = value.trim();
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
    const parentTransform = this.parent?.getTransform();
    if (parentTransform && this.transform) return parentTransform.compose(this.transform);
    return this.transform ?? parentTransform;
  }

  toShape(svgData) {
    throw new Error("must override toShape()");
  }
};
