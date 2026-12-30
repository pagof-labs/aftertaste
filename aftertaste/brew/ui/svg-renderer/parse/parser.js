const { parse } = require("svgson");
const { mainLog, LogLevel } = require("../../../engine/utils/log");
const { ElementCircle } = require("./elements/element-circle");
const { parseNumber } = require("./elements/element");
const { ElementGroup } = require("./elements/element-group");
const { ElementLine } = require("./elements/element-line");
const { ElementPath } = require("./elements/element-path");
const { ElementPolygon } = require("./elements/element-polygon");
const { ScreenSettings } = require("./graphics/screen-settings");
const { ElementEllipse } = require("./elements/element-ellipse");
const { ElementPolyline } = require("./elements/element-polyline");
const { ElementRect } = require("./elements/element-rect");

const SVGElement = Object.freeze({
  CIRCLE_ELEMENT_NAME: "circle",
  ELLIPSE_ELEMENT_NAME: "ellipse",
  GROUP_ELEMENT_NAME: "g",
  LINE_ELEMENT_NAME: "line",
  PATH_ELEMENT_NAME: "path",
  POLYGON_ELEMENT_NAME: "polygon",
  POLYLINE_ELEMENT_NAME: "polyline",
  RECT_ELEMENT_NAME: "rect",
  USE_ELEMENT_NAME: "use",
});

/** What they contain is drawn only where something refers to it */
const NOT_DRAWN = ["defs", "symbol", "clipPath", "mask", "marker", "pattern"];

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
  nodesById = new Map();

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
    this.findIds(this.imgDocument);
    const root = new ElementGroup({ ...this.imgDocument, parent: null });
    this.addClip(root);
    this.parseNodes(this.imgDocument.children, root);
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

  findIds(node) {
    const { id } = node.attributes;
    if (id && !this.nodesById.has(id)) this.nodesById.set(id, node);
    node.children.forEach((child) => this.findIds(child));
  }

  /**
   * @param {object[]} [usedNodes] - Those of the `use` which are being drawn, because they can refer to themselves
   * @param {object[]} [clip] - Where to add the elements, if they are the shapes of a clip path
   */
  parseNodes(nodes, parent, usedNodes = [], clip = null) {
    for (const node of nodes) {
      if (NOT_DRAWN.includes(node.name)) continue;
      if (node.name == SVGElement.USE_ELEMENT_NAME) {
        this.parseUse(node, parent, usedNodes, clip);
        continue;
      }
      const element = this.createElement({ ...node, parent });
      if (element) {
        if (clip) {
          clip.push(element);
        } else {
          this.addClip(element);
          this.svgData.add(element);
        }
      }
      this.parseNodes(node.children, element ?? parent, usedNodes, clip);
    }
  }

  /** The clip paths of a clip path and of its shapes are ignored, and so are those in units of the bounding box */
  addClip(element) {
    const [, id] = /^\s*url\(\s*["']?#([^"')]+?)["']?\s*\)/.exec(element.clipPath ?? "") ?? [];
    const node = this.nodesById.get(id);
    if (node?.name != "clipPath" || node.attributes.clipPathUnits == "objectBoundingBox") return;

    const clip = [];
    this.parseNodes(node.children, new ElementGroup({ ...node, parent: element }), [], clip);
    element.clips = [...element.clips, clip];
  }

  parseUse(node, parent, usedNodes, clip) {
    const { href, "xlink:href": oldHref, x, y } = node.attributes;
    const target = this.nodesById.get((href ?? oldHref ?? "").trim().replace(/^#/, ""));
    if (!target || usedNodes.includes(target)) return;

    const transform = `${node.attributes.transform ?? ""} translate(${parseNumber(x)} ${parseNumber(y)})`;
    const group = new ElementGroup({ attributes: { ...node.attributes, transform }, parent });
    if (!clip) this.addClip(group);
    const targetNode = target.name == "symbol" ? { ...target, name: SVGElement.GROUP_ELEMENT_NAME } : target;
    this.parseNodes([targetNode], group, [...usedNodes, target], clip);
  }

  createElement(node) {
    switch (node.name) {
      case SVGElement.CIRCLE_ELEMENT_NAME:
        return new ElementCircle(node);
      case SVGElement.ELLIPSE_ELEMENT_NAME:
        return new ElementEllipse(node);
      case SVGElement.GROUP_ELEMENT_NAME:
        return new ElementGroup(node);
      case SVGElement.LINE_ELEMENT_NAME:
        return new ElementLine(node);
      case SVGElement.PATH_ELEMENT_NAME:
        return new ElementPath(node);
      case SVGElement.POLYGON_ELEMENT_NAME:
        return new ElementPolygon(node);
      case SVGElement.POLYLINE_ELEMENT_NAME:
        return new ElementPolyline(node);
      case SVGElement.RECT_ELEMENT_NAME:
        return new ElementRect(node);
      default:
        return null;
    }
  }
}

exports.parseSVG = async (imgFile) => {
  let parser = new SVGParser(imgFile);
  return await parser.getSvgData();
};
