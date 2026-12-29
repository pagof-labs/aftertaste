const { parse } = require("svgson");
const { mainLog, LogLevel } = require("../../../engine/utils/log");
const { ElementCircle } = require("./elements/element-circle");
const { ElementGroup } = require("./elements/element-group");
const { ElementLine } = require("./elements/element-line");
const { ElementPath } = require("./elements/element-path");
const { ElementPolygon } = require("./elements/element-polygon");
const { ScreenSettings } = require("./graphics/screen-settings");
const { ElementEllipse } = require("./elements/element-ellipse");
const { ElementPolyline } = require("./elements/element-polyline");

const SVGElement = Object.freeze({
  CIRCLE_ELEMENT_NAME: "circle",
  ELLIPSE_ELEMENT_NAME: "ellipse",
  GROUP_ELEMENT_NAME: "g",
  LINE_ELEMENT_NAME: "line",
  PATH_ELEMENT_NAME: "path",
  POLYGON_ELEMENT_NAME: "polygon",
  POLYLINE_ELEMENT_NAME: "polyline",
});

class SVGData {
  OX;
  OY;
  LX;
  LY;
  elements = [];
  viewbox;

  add(element) {
    this.elements.push(element);
  }
}

class SVGParser {
  imgFile;
  imgContents;
  imgDocument;
  parsed;

  svgData;

  constructor(imgFile) {
    this.imgFile = imgFile;
    this.parsed = false;
    this.svgData = new SVGData();
  }

  async getSvgData() {
    if (!this.parsed) {
      await this.run();
    }
    return this.svgData;
  }

  async run() {
    this.imgContents = await this.imgFile.load();
    this.imgDocument = await parse(this.imgContents);
    this.parseHeader();
    this.parseDocument();
    this.parsed = true;
  }

  parseHeader() {
    const { width, height, viewBox } = this.imgDocument.attributes;
    const [x, y, viewBoxWidth, viewBoxHeight] = (viewBox ?? "").trim().split(/[\s,]+/).map((n) => parseInt(n));

    if ([x, y].every(Number.isFinite) && viewBoxWidth > 0 && viewBoxHeight > 0) {
      this.svgData.viewbox = { x, y, width: viewBoxWidth, height: viewBoxHeight };
      this.svgData.OX = x;
      this.svgData.OY = y;
      this.svgData.LX = viewBoxWidth;
      this.svgData.LY = viewBoxHeight;
    } else {
      this.svgData.OX = 0;
      this.svgData.OY = 0;
      this.svgData.LX = parseInt(width) || ScreenSettings.LX;
      this.svgData.LY = parseInt(height) || ScreenSettings.LY;
    }
  }

  parseDocument(root = null, level = 0, parent = null) {
    if (!root) {
      root = this.imgDocument;
    }

    let children = root.children;
    for (let i = 0; i < children.length; i++) {
      let node = children[i];
      node.parent = parent;
      let element = null;
      switch (node.name) {
        case SVGElement.CIRCLE_ELEMENT_NAME: {
          element = new ElementCircle(node);
          break;
        }

        case SVGElement.ELLIPSE_ELEMENT_NAME: {
          element = new ElementEllipse(node);
          break;
        }

        case SVGElement.GROUP_ELEMENT_NAME: {
          element = new ElementGroup(node);
          break;
        }

        case SVGElement.LINE_ELEMENT_NAME: {
          element = new ElementLine(node);
          break;
        }

        case SVGElement.PATH_ELEMENT_NAME: {
          element = new ElementPath(node);
          break;
        }

        case SVGElement.POLYGON_ELEMENT_NAME: {
          element = new ElementPolygon(node);
          break;
        }

        case SVGElement.POLYLINE_ELEMENT_NAME: {
          element = new ElementPolyline(node);
          break;
        }
      }

      if (element != null) {
        this.svgData.add(element);
        let indent = level > 0 ? "    ".repeat(level) : "";
      }

      if (node.children.length > 0) {
        this.parseDocument(node, level + 1, element);
      }
    }
  }
}

exports.parseSVG = async (imgFile) => {
  let parser = new SVGParser(imgFile);
  return await parser.getSvgData();
};
