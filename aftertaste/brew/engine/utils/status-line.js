// The texts which the player always sees above the picture, with the values of the variables: "Score: {score}". Shared by the
// worker and the page

const STATUS_LINE_PARTS = Object.freeze(["left", "center", "right"]);

/**
 * Only the parts which have a text, always in the same order. A wrong value is the same as a missing one
 * @returns {{ left?: string, center?: string, right?: string }}
 */
const normalizeStatusLine = (value) =>
  Object.fromEntries(
    STATUS_LINE_PARTS.map((part) => [part, typeof value?.[part] === "string" ? value[part].trim() : ""]).filter(
      ([, text]) => text,
    ),
  );

/** A copy with each text changed by a function */
const mapStatusLine = (statusLine, change) =>
  Object.fromEntries(Object.entries(statusLine).map(([part, text]) => [part, change(text)]));

exports.STATUS_LINE_PARTS = STATUS_LINE_PARTS;
exports.normalizeStatusLine = normalizeStatusLine;
exports.mapStatusLine = mapStatusLine;
