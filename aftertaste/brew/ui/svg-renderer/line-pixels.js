/** The pixels of a line, as [x, y] */
exports.getLinePixels = function* (x1, y1, x2, y2) {
  // e.g. a path with wrong numbers: the loop would never reach the end
  if (![x1, y1, x2, y2].every(Number.isFinite)) return;

  let dx = Math.abs(x2 - x1);
  let dy = Math.abs(y2 - y1);
  let sx = x1 < x2 ? 1 : -1;
  let sy = y1 < y2 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    yield [Math.round(x1), Math.round(y1)];

    if (Math.abs(x1 - x2) < 1 && Math.abs(y1 - y2) < 1) {
      break;
    }
    let e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x1 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y1 += sy;
    }
  }
};
