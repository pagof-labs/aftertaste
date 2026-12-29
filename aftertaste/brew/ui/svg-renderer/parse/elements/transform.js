const { Patterns } = require("./patterns");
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

  static fromAttribute(attribute) {
    if (attribute) {
      let a;
      let b;
      let c;
      let d;
      let e;
      let f;
      attribute = attribute.trim();

      let m = Patterns.matrix.exec(attribute);
      if (m) {
        a = parseFloat(m[1]);
        b = parseFloat(m[3]);
        c = parseFloat(m[5]);
        d = parseFloat(m[7]);
        e = parseFloat(m[9]);
        f = parseFloat(m[11]);
        return new Transform(a, b, c, d, e, f);
      }

      m = Patterns.rotate.exec(attribute);
      if (m) {
        a = parseFloat(m[1]);
        b = parseFloat(m[3]);
        c = parseFloat(m[5]);
        d = parseFloat(m[7]);
        return new Transform(a, b, c, d);
      }

      m = Patterns.translate.exec(attribute);
      if (m) {
        e = parseFloat(m[1]);
        f = parseFloat(m[3]);
        return new Transform(1, 0, 0, 1, e, f);
      }

      throw new Error("Invalid transform attribute '" + attribute + "'");
    }

    // else it creates identity
    return this.identity();
  }

  static identity() {
    return new Transform();
  }

  apply(arg) {
    if (arg instanceof Point) {
      // prettier-ignore
      return new Point(arg.x * this.a + arg.y * this.c + this.e,
                       arg.x * this.b + arg.y * this.d + this.f);
    } else {
      return this.a * arg;
    }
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
