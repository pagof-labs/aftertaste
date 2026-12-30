const { parseNumbers } = require("./numbers");
const { Point } = require("./point");

class Transform {
  a;
  b;
  c;
  d;
  e;
  f;

  constructor(a = 1.0, b = 0.0, c = 0.0, d = 1.0, e = 0.0, f = 0.0) {
    this.a = a;
    this.b = b;
    this.c = c;
    this.d = d;
    this.e = e;
    this.f = f;
  }

  /** A list of transforms, e.g. "translate(10 20) scale(-1 1)". It is ignored if it is invalid, as in the browsers */
  static fromAttribute(attribute) {
    let result = this.identity();
    for (const [, name, args] of (attribute ?? "").matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
      const transform = this.fromFunction(name, parseNumbers(args));
      if (!transform) return this.identity();
      result = result.compose(transform);
    }
    return result;
  }

  static fromFunction(name, numbers) {
    const [n1, n2, n3] = numbers;
    if (numbers.length == 0) return null;
    switch (name) {
      case "matrix":
        return numbers.length == 6 ? new Transform(...numbers) : null;

      case "translate":
        return new Transform(1, 0, 0, 1, n1, n2 ?? 0);

      case "scale":
        return new Transform(n1, 0, 0, n2 ?? n1);

      case "rotate": {
        const angle = (n1 * Math.PI) / 180;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const rotation = new Transform(cos, sin, -sin, cos);
        if (n2 === undefined) return rotation;
        // around a point
        return new Transform(1, 0, 0, 1, n2, n3 ?? 0)
          .compose(rotation)
          .compose(new Transform(1, 0, 0, 1, -n2, -(n3 ?? 0)));
      }

      case "skewX":
        return new Transform(1, 0, Math.tan((n1 * Math.PI) / 180), 1);

      case "skewY":
        return new Transform(1, Math.tan((n1 * Math.PI) / 180), 0, 1);

      default:
        return null;
    }
  }

  static identity() {
    return new Transform();
  }

  apply(point) {
    // prettier-ignore
    return new Point(point.x * this.a + point.y * this.c + this.e,
                     point.x * this.b + point.y * this.d + this.f);
  }

  /** How much it enlarges, on average in all the directions */
  getScale() {
    return Math.sqrt(Math.abs(this.a * this.d - this.b * this.c));
  }

  compose(u) {
    return new Transform(
      this.a * u.a + this.c * u.b,
      this.b * u.a + this.d * u.b,
      this.a * u.c + this.c * u.d,
      this.b * u.c + this.d * u.d,
      this.a * u.e + this.c * u.f + this.e,
      this.b * u.e + this.d * u.f + this.f
    );
  }
}

exports.Transform = Transform;
