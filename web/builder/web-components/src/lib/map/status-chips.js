// The statuses of a location which fit in its box on the map
import { BOX } from "./map-geometry.js";

const WIDTH = BOX.width - 24; // without the borders and the padding
const ROWS = 3; // of statuses. The badges of the characters and of the things take one of them
const GAP = 4;
const PADDING = 12; // with the border

let context;
/** The width of a text in a chip */
function measureText(text) {
  context ??= document.createElement("canvas").getContext("2d");
  context.font = `10px ${getComputedStyle(document.body).fontFamily}`;
  return Math.ceil(context.measureText(text).width);
}

/** Whether what has these widths fits, going to a new row as the browser does */
function doFit(widths, rows) {
  let [row, used] = [1, 0];
  for (const fullWidth of widths) {
    const width = Math.min(WIDTH, fullWidth);
    if (used > 0 && used + GAP + width > WIDTH) [row, used] = [row + 1, 0];
    used += (used > 0 ? GAP : 0) + width;
  }
  return row <= rows;
}

/**
 * @returns {{ shown: Object[], hidden: Object[] }} the items to show, and those which are replaced by "+N", in the same
 *   order. The current one, if any, is shown instead of the last which would fit
 */
function limit(items, getWidth, measure, rows) {
  const current = items.findIndex(({ isCurrent }) => isCurrent);
  const split = (count) => {
    const isShown = (_, index) => (current < count ? index < count : index < count - 1 || index === current);
    return { shown: items.filter(isShown), hidden: items.filter((item, index) => !isShown(item, index)) };
  };
  const isFitting = ({ shown, hidden }) =>
    doFit([...shown.map(getWidth), ...(hidden.length > 0 ? [measure(`+${hidden.length}`) + PADDING] : [])], rows);

  let count = items.length;
  while (count > 0 && !isFitting(split(count))) count--;
  return count > 0 ? split(count) : { shown: [], hidden: items };
}

/**
 * @param {Array<{ label: string, isCurrent?: boolean }>} statuses
 * @param {boolean} [hasBadges] - They take one of the rows
 * @param {(text: string) => number} [measure]
 */
export const limitStatuses = (statuses, hasBadges = false, measure = measureText) =>
  limit(statuses, ({ label }) => measure(label) + PADDING, measure, hasBadges ? ROWS - 1 : ROWS);
