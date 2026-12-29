const { GraphCoords } = require("../graphics/graph-coords");
const { GraphLine } = require("../graphics/graph-line");
const { Shape } = require("./shape");

exports.ShapePath = class extends Shape {
  points = [];
  linePoints = [];
  quadraticPoints = [];
  cubicPoints = [];

  constructor(svgData, stroke, points, linePoints, quadraticPoints, cubicPoints) {
    super(svgData, stroke);
    this.points.push(...points);
    this.linePoints.push(...linePoints);
    this.quadraticPoints.push(...quadraticPoints);
    this.cubicPoints.push(...cubicPoints);
  }

  *yieldRenderLines() {
    for (let lp of this.linePoints) {
      if (this.points[lp.i1] && this.points[lp.i2]) {
        yield new GraphLine(
          new GraphCoords(this.svgData, this.points[lp.i1].x, this.points[lp.i1].y),
          new GraphCoords(this.svgData, this.points[lp.i2].x, this.points[lp.i2].y),
          this.stroke
        );
      }
    }

    for (let lp of this.quadraticPoints) {
      for (let line of this._renderBezier([
        new GraphCoords(this.svgData, this.points[lp.i1].x, this.points[lp.i1].y),
        new GraphCoords(this.svgData, this.points[lp.i2].x, this.points[lp.i2].y),
        new GraphCoords(this.svgData, this.points[lp.i3].x, this.points[lp.i3].y),
      ])) {
        yield line;
      }
    }

    for (let lp of this.cubicPoints) {
      for (let line of this._renderBezier([
        new GraphCoords(this.svgData, this.points[lp.i1].x, this.points[lp.i1].y),
        new GraphCoords(this.svgData, this.points[lp.i2].x, this.points[lp.i2].y),
        new GraphCoords(this.svgData, this.points[lp.i3].x, this.points[lp.i3].y),
        new GraphCoords(this.svgData, this.points[lp.i4].x, this.points[lp.i4].y),
      ])) {
        yield line;
      }
    }
  }

  *yieldRenderPoints() {
    // NOP
  }

  _deCasteljau(points, t) {
    while (points.length > 1) {
      let midpoints = [];
      for (let i = 0; i + 1 < points.length; ++i) {
        let ax = points[i].x;
        let ay = points[i].y;
        let bx = points[i + 1].x;
        let by = points[i + 1].y;
        midpoints.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t });
      }
      points = midpoints;
      if (points.length == 1) {
        return midpoints[0];
      }
    }
  }

  _pathLength(points) {
    let length = 0;
    for (let i = 1; i < points.length; ++i) {
      let dx = points[i].x - points[i - 1].x;
      let dy = points[i].y - points[i - 1].y;
      length += Math.sqrt(dx * dx + dy * dy);
    }
    return length;
  }

  *_renderBezier(points) {
    let n = Math.round(this._pathLength(points)) + 1;
    let p1 = points[0];
    for (let i = 1; i <= n - 1; ++i) {
      let p2 = this._deCasteljau(points, i / n);
      yield new GraphLine(p1, p2, this.stroke);
      p1 = p2;
    }
    yield new GraphLine(p1, points[points.length - 1], this.stroke);
  }
};
