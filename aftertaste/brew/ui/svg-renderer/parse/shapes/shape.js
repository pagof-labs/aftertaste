exports.Shape = class {
  svgData;
  stroke;

  constructor(svgData, stroke) {
    this.svgData = svgData;
    this.stroke = stroke;
  }

  renderLines() {
    let linesFinal = [];
    for (let l of this.yieldRenderLines()) {
      if (l.p1.x != l.p2.x || l.p1.y != l.p2.y) {
        linesFinal.push(l);
      }
    }
    return linesFinal;
  }

  *yieldRenderLines() {
    throw new Error("must override yieldRenderLines()");
  }

  /** The lines which are not drawn, but close the area of the shape */
  *yieldClosingLines() {}

  renderPoints() {
    return this.renderPointsImpl();
  }

  *yieldRenderPoints() {
    throw new Error("must override yieldRenderPoints()");
  }
};
