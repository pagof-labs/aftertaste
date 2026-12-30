const { ShapePath } = require("../shapes/shape-path");
const { CubicPoints } = require("./cubic-points");
const { Element, addStartEnd, addPushLog } = require("./element");
const { LinePoints } = require("./line-points");
const { Patterns } = require("./patterns");
const { Point } = require("./point");
const { QuadraticPoints } = require("./quadratic-points");

exports.ElementPath = class extends Element {
  points = [];
  linePoints = [];
  quadraticPoints = [];
  cubicPoints = [];
  closingPoints = []; // of the parts which are not closed

  constructor(data) {
    super();
    addPushLog(this.points);
    if (data.hasOwnProperty("attributes") && data.hasOwnProperty("parent")) {
      this.init(data);
      this.parseAttributes(data.attributes);
    }
  }

  parseAttributes(attributes) {
    let dAttribute = (attributes["d"] ?? "").replace(/\s+/g, " ").trim();

    let x = 0.0;
    let y = 0.0;
    let i = 0;
    let start = 0; // of the current subpath
    let cx = 0.0;
    let cy = 0.0;
    let oldDAttribute;
    if (dAttribute.length > 0) {
      let m1;
      do {
        dAttribute = dAttribute.trim();
        if (oldDAttribute == dAttribute) {
          break;
        }
        oldDAttribute = dAttribute;
        // moveto
        m1 = Patterns.pathMoveto.exec(dAttribute);
        if (m1) {
          addStartEnd(m1);
          let pointsString = m1[2].trim();
          if (pointsString.length > 0) {
            let m2;
            this.addClosingPoints(i, start);
            start = i;
            do {
              m2 = Patterns.pointSequence.exec(pointsString);
              if (m2) {
                addStartEnd(m2);
                x = parseFloat(m2[1].trim());
                y = parseFloat(m2[3].trim());
                if ("m" == m1[1]) {
                  x = cx + x;
                  y = cy + y;
                }
                this.points.push(new Point(x, y));
                // the points after the first one are lines
                if (i > start) this.linePoints.push(new LinePoints(i - 1, i));
                cx = x;
                cy = y;
                i++;
                pointsString = pointsString.substring(m2.end(5)).trim();
              }
            } while (pointsString.length > 0);
          }
          dAttribute = dAttribute.substring(m1.end(2)).trim();
          continue;
        }

        // lineto
        m1 = Patterns.pathLineto.exec(dAttribute.trim());
        if (m1) {
          addStartEnd(m1);
          let pointsString = m1[2].trim();
          if (pointsString.length > 0) {
            let m2;
            do {
              m2 = Patterns.pointSequence.exec(pointsString);
              if (m2) {
                addStartEnd(m2);
                x = parseFloat(m2[1].trim());
                y = parseFloat(m2[3].trim());
                if ("l" == m1[1]) {
                  x = cx + x;
                  y = cy + y;
                }
                this.points.push(new Point(x, y));
                this.linePoints.push(new LinePoints(i - 1, i));
                cx = x;
                cy = y;
                i++;
                pointsString = pointsString.substring(m2.end(5)).trim();
              }
            } while (pointsString.length > 0);
          }
          dAttribute = dAttribute.substring(m1.end(2)).trim();
          continue;
        }

        // horizontal
        m1 = Patterns.pathHorizontal.exec(dAttribute.trim());
        if (m1) {
          addStartEnd(m1);
          let pointsString = m1[2].trim();
          if (pointsString.length > 0) {
            let m2;
            do {
              m2 = Patterns.pointSequence.exec(pointsString);
              if (m2) {
                addStartEnd(m2);
                x = parseFloat(m2[1].trim());
                if ("h" == m1[1]) {
                  x = cx + x;
                }
                this.points.push(new Point(x, cy));
                this.linePoints.push(new LinePoints(i - 1, i));
                cx = x;
                i++;
                pointsString = pointsString.substring(m2.end(5)).trim();
              }
            } while (pointsString.length > 0);
          }
          dAttribute = dAttribute.substring(m1.end(2)).trim();
          continue;
        }

        // vertical
        m1 = Patterns.pathVertical.exec(dAttribute.trim());
        if (m1) {
          addStartEnd(m1);
          let pointsString = m1[2].trim();
          if (pointsString.length > 0) {
            let m2;
            do {
              m2 = Patterns.pointSequence.exec(pointsString);
              if (m2) {
                addStartEnd(m2);
                y = parseFloat(m2[1].trim());
                if ("v" == m1[1]) {
                  y = cy + y;
                }
                this.points.push(new Point(cx, y));
                this.linePoints.push(new LinePoints(i - 1, i));
                cy = y;
                i++;
                pointsString = pointsString.substring(m2.end(5)).trim();
              }
            } while (pointsString.length > 0);
          }
          dAttribute = dAttribute.substring(m1.end(2)).trim();
          continue;
        }

        // quadratic
        m1 = Patterns.pathQuadratic.exec(dAttribute.trim());
        if (m1) {
          addStartEnd(m1);
          let pointsString = m1[2].trim();
          if (pointsString.length > 0) {
            let j = 0;
            let m2;
            do {
              m2 = Patterns.pointSequence.exec(pointsString);
              if (m2) {
                addStartEnd(m2);
                x = parseFloat(m2[1].trim());
                y = parseFloat(m2[3].trim());
                if ("q" == m1[1]) {
                  x = cx + x;
                  y = cy + y;
                }
                this.points.push(new Point(x, y));
                if (j > 0) {
                  this.quadraticPoints.push(new QuadraticPoints(i - 2, i - 1, i));
                  cx = x;
                  cy = y;
                  j = 0;
                } else {
                  j++;
                }
                i++;
                pointsString = pointsString.substring(m2.end(5)).trim();
              }
            } while (pointsString.length > 0);
          }
          dAttribute = dAttribute.substring(m1.end(2)).trim();
          continue;
        }

        // cubic
        m1 = Patterns.pathCubic.exec(dAttribute.trim());
        if (m1) {
          addStartEnd(m1);
          let pointsString = m1[2].trim();
          if (pointsString.length > 0) {
            let j = 0;
            let m2;
            do {
              m2 = Patterns.pointSequence.exec(pointsString);
              if (m2) {
                addStartEnd(m2);
                x = parseFloat(m2[1].trim());
                y = parseFloat(m2[3].trim());
                if ("c" == m1[1]) {
                  x = cx + x;
                  y = cy + y;
                }
                this.points.push(new Point(x, y));
                if (j > 1) {
                  this.cubicPoints.push(new CubicPoints(i - 3, i - 2, i - 1, i));
                  cx = x;
                  cy = y;
                  j = 0;
                } else {
                  j++;
                }
                i++;
                pointsString = pointsString.substring(m2.end(5)).trim();
              }
            } while (pointsString.length > 0);
          }
          dAttribute = dAttribute.substring(m1.end(2)).trim();
          continue;
        }

        // cubic smooth
        m1 = Patterns.pathCubicSmooth.exec(dAttribute.trim());
        if (m1) {
          addStartEnd(m1);
          let pointsString = m1[2].trim();
          if (pointsString.length > 0) {
            let j = 0;
            let m2;
            do {
              m2 = Patterns.pointSequence.exec(pointsString);
              if (m2) {
                addStartEnd(m2);
                x = parseFloat(m2[1].trim());
                y = parseFloat(m2[3].trim());
                if ("s" == m1[1]) {
                  x = cx + x;
                  y = cy + y;
                }
                if (j == 0) {
                  // reflect last control point
                  let lastCubicPoint = this.cubicPoints[this.cubicPoints.length - 1];
                  this.points.push(
                    new Point(
                      2 * this.points[lastCubicPoint.i4].x - this.points[lastCubicPoint.i3].x,
                      2 * this.points[lastCubicPoint.i4].y - this.points[lastCubicPoint.i3].y
                    )
                  );
                  i++;
                }
                this.points.push(new Point(x, y));
                if (j > 0) {
                  this.cubicPoints.push(new CubicPoints(i - 3, i - 2, i - 1, i));
                  cx = x;
                  cy = y;
                  j = 0;
                } else {
                  j++;
                }
                i++;
                pointsString = pointsString.substring(m2.end(5)).trim();
              }
            } while (pointsString.length > 0);
          }
          dAttribute = dAttribute.substring(m1.end(2)).trim();
          continue;
        }

        // closepath
        m1 = Patterns.pathClosepath.exec(dAttribute.trim());
        if (m1) {
          addStartEnd(m1);
          if (i > 0) {
            this.linePoints.push(new LinePoints(i - 1, start));
            // what follows starts from there
            ({ x: cx, y: cy } = this.points[start]);
            this.points.push(new Point(cx, cy));
            start = i;
            i++;
          }
          dAttribute = dAttribute.substring(m1.end(1)).trim();
          continue;
        }
      } while (dAttribute.length > 0);
      this.addClosingPoints(i, start);
    }
  }

  addClosingPoints(i, start) {
    if (i - 1 > start) this.closingPoints.push(new LinePoints(i - 1, start));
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
    return new ShapePath(
      svgData,
      this.stroke,
      shapePoints,
      this.linePoints,
      this.quadraticPoints,
      this.cubicPoints,
      this.closingPoints
    );
  }
};
