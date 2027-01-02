const { test } = require("node:test");
const assert = require("node:assert/strict");
const { rasterize } = require("../aftertaste/brew/ui/svg-renderer/renderer");
const { PixelBatch } = require("../aftertaste/brew/ui/svg-renderer/pixel-batch");

async function draw(count, isAnimated) {
  const messages = [];
  const batch = new PixelBatch((pixels) => messages.push(pixels), isAnimated);
  const start = performance.now();
  for (let i = 0; i < count; i++) await batch.put(i, 0, "#fff");
  batch.flush();
  assert.deepEqual(messages.flat().map(([x]) => x), Array.from({ length: count }, (_, i) => i));
  return { messages, ms: performance.now() - start };
}

test("the pixels are sent in order, in few messages", async () => {
  const { messages } = await draw(12000, false);
  assert.equal(messages.length, 3);
});

test("the speed of an animation does not depend on how long the timers last", async (t) => {
  // a clock which only the timers move: 90 ms at least is a busy browser
  let now = 0;
  let shortest = 0;
  t.mock.method(performance, "now", () => now);
  t.mock.method(globalThis, "setTimeout", (callback, ms) => {
    now += Math.max(ms, shortest);
    setImmediate(callback);
  });
  for (shortest of [0, 90]) {
    const { ms } = await draw(1000, true);
    assert.ok(ms > 700 && ms < 900, `${ms} ms`);
  }
});

const SIZE = 'viewBox="0 0 400 225"';

/** The pixels of a picture, as "x,y". Fails instead of drawing forever */
async function rasterizeSvg(attributes, content) {
  const pixels = [];
  await rasterize({ load: async () => `<svg ${attributes}>${content}</svg>` }, (x, y) => {
    assert.ok(pixels.length < 10000, "the drawing never ends");
    pixels.push(`${x},${y}`);
  });
  return pixels;
}

test("the missing and invalid coordinates of a line are 0", async () => {
  const expected = await rasterizeSvg(SIZE, '<line x1="0" y1="0" x2="50" y2="20"/>');
  assert.equal(expected.length, 51);
  assert.deepEqual(await rasterizeSvg(SIZE, '<line x2="50" y2="20"/>'), expected);
  assert.deepEqual(await rasterizeSvg(SIZE, '<line x1="a" y1="" x2="50" y2="20"/>'), expected);
});

test("the size of a picture can be written in several ways, or be missing", async () => {
  const line = '<line x1="0" y1="0" x2="50" y2="20"/>';
  const expected = await rasterizeSvg(SIZE, line);
  for (const size of ['width="400" height="225"', 'viewBox="0,0,400,225"', 'viewBox="none"', 'viewBox="0 0 0 0"', ""]) {
    assert.deepEqual(await rasterizeSvg(size, line), expected, size);
  }
});

test("shapes with wrong numbers do not draw forever", async () => {
  await rasterizeSvg(SIZE, '<circle r="5"/><ellipse rx="a" ry="5"/><path d="M 1 L 2"/><path d="M a b L 3 4"/>');
  assert.deepEqual(await rasterizeSvg(SIZE, '<polyline points="a,b"/><polygon points="?"/><polyline/>'), []);
});

test("the points of a polyline can have any separator", async () => {
  const expected = await rasterizeSvg(SIZE, '<polyline points="1,2 30,4 5,60"/>');
  assert.ok(expected.length > 0);
  assert.deepEqual(await rasterizeSvg(SIZE, '<polyline points="1 2, 30 4,5 60"/>'), expected);
});

/** The colors of the pixels of a picture */
async function getColors(content) {
  const colors = new Set();
  await rasterize({ load: async () => `<svg ${SIZE}>${content}</svg>` }, (x, y, color) => colors.add(color));
  return [...colors];
}

test("a group with a transform can be inside one without it", async () => {
  const expected = await rasterizeSvg(SIZE, '<line x1="10" y1="20" x2="60" y2="40"/>');
  const line = '<line x2="50" y2="20"/>';
  assert.deepEqual(await rasterizeSvg(SIZE, `<g><g transform="translate(10 20)">${line}</g></g>`), expected);
  assert.deepEqual(await rasterizeSvg(SIZE, `<g transform="translate(10 20)"><g>${line}</g></g>`), expected);
});

test("a transform can be a list of functions", async () => {
  const draw = (transform) => rasterizeSvg(SIZE, `<line x1="10" y1="0" x2="60" y2="0" transform="${transform}"/>`);
  const line = (points) => rasterizeSvg(SIZE, `<polyline points="${points}"/>`);
  assert.deepEqual(await draw("translate(100 5) scale(-1 1)"), await line("90,5 40,5"));
  assert.deepEqual(await draw("translate(5)"), await line("15,0 65,0"));
  assert.deepEqual(await draw("rotate(90 10 0)"), await line("10,0 10,50"));
  assert.deepEqual(await draw("wrong(1)"), await line("10,0 60,0"));
});

test("the color is inherited from the groups", async () => {
  const line = '<line x2="50" y2="20"/>';
  assert.deepEqual(await getColors(`<g stroke="#f00000"><g>${line}</g></g>`), ["#f00000"]);
  assert.deepEqual(await getColors(`<g style="stroke: #f00000"><g stroke="#00f000">${line}</g></g>`), ["#00f000"]);
  assert.deepEqual(await getColors(`<g stroke="none">${line}</g>`), []);
});

test("what is in defs is drawn only where it is used", async () => {
  const defs = '<defs><g id="a"><line x2="50" y2="20"/></g></defs>';
  assert.deepEqual(await rasterizeSvg(SIZE, defs), []);
  const expected = await rasterizeSvg(SIZE, '<line x1="10" y1="20" x2="60" y2="40"/>');
  assert.deepEqual(await rasterizeSvg(SIZE, `${defs}<use xlink:href="#a" transform="translate(10 20)"/>`), expected);
  assert.deepEqual(await rasterizeSvg(SIZE, `${defs}<use href="#a" x="10" y="20"/>`), expected);
  assert.deepEqual(await rasterizeSvg(SIZE, '<use href="#missing"/><g id="b"><use href="#b"/></g>'), []);
});

test("a rectangle is drawn if it has a stroke", async () => {
  const expected = await rasterizeSvg(SIZE, '<polygon points="10,20 40,20 40,30 10,30"/>');
  const rect = 'x="10" y="20" width="30" height="10"';
  assert.deepEqual(await rasterizeSvg(SIZE, `<rect ${rect} stroke="white"/>`), expected);
  assert.deepEqual(await rasterizeSvg(SIZE, `<rect ${rect} fill="black"/>`), []);
});

test("each part of a path is closed on its own start", async () => {
  const expected = await rasterizeSvg(SIZE, '<path d="M50 50 L60 50 L60 60 L50 50 L40 50"/>');
  assert.deepEqual(await rasterizeSvg(SIZE, '<path d="M0 0 M50 50 60 50\n60 60 Z h-10"/>'), expected);
});

/** The pixels of a horizontal line from 0 to 100 which are drawn, as ranges of x */
async function getClippedRanges(clipPath, attributes = 'clip-path="url(#c)"') {
  const line = `<g ${attributes}><line y1="10" x2="100" y2="10"/></g>`;
  const pixels = await rasterizeSvg(SIZE, `<defs><clipPath id="c">${clipPath}</clipPath></defs>${line}`);
  const ranges = [];
  for (const x of pixels.map((pixel) => parseInt(pixel))) {
    if (ranges.at(-1)?.[1] == x - 1) ranges.at(-1)[1] = x;
    else ranges.push([x, x]);
  }
  return ranges;
}

test("only what is inside a clip path is drawn", async () => {
  const rect = '<rect x="20" y="0" width="30" height="20"/>';
  assert.deepEqual(await getClippedRanges(rect), [[20, 50]]);
  assert.deepEqual(await getClippedRanges(rect, "style=\"clip-path: url('#c')\""), [[20, 50]]);
  assert.deepEqual(await getClippedRanges(`${rect}<circle cx="80" cy="10" r="5"/>`), [
    [20, 50],
    [75, 85],
  ]);
  // open shapes are closed
  assert.deepEqual(await getClippedRanges('<path d="M20 0 V20 H50 V0 M70 0 V20 H80 V0"/>'), [
    [20, 50],
    [70, 80],
  ]);
  assert.deepEqual(await getClippedRanges('<polyline points="20,0 20,20 50,20 50,0"/>'), [[20, 50]]);
  assert.deepEqual(await getClippedRanges(""), []);
});

test("a clip path can have a hole", async () => {
  const path = (rule) => `<path ${rule} d="M-5 -5 H200 V50 H-5 Z M20 0 H50 V20 H20 Z"/>`;
  assert.deepEqual(await getClippedRanges(path('clip-rule="evenodd"')), [
    [0, 20],
    [50, 100],
  ]);
  assert.deepEqual(await getClippedRanges(path("")), [[0, 100]]);
});

test("a clip path follows the transform of its element, and adds to those of the groups", async () => {
  const rect = '<rect x="20" y="-50" width="30" height="100"/>';
  const clip = 'clip-path="url(#c)"';
  assert.deepEqual(await getClippedRanges(rect, `${clip} transform="translate(100 0)"`), [[120, 150]]);
  const content = `<clipPath id="c">${rect}</clipPath><g ${clip}><g ${clip} transform="translate(10 0)"><line x2="100"/></g></g>`;
  const pixels = await rasterizeSvg(SIZE, content);
  assert.deepEqual([pixels[0], pixels.at(-1)], ["30,0", "50,0"]);
});

test("a clip path which is missing or refers to itself does not stop the drawing", async () => {
  assert.deepEqual(await getClippedRanges("", 'clip-path="url(#missing)"'), [[0, 100]]);
  assert.deepEqual(await getClippedRanges("", 'clip-path="none"'), [[0, 100]]);
  const rect = '<rect clip-path="url(#c)" x="20" width="30" height="20"/>';
  assert.deepEqual(await getClippedRanges(`${rect}<use href="#c"/>`), [[20, 50]]);
});
