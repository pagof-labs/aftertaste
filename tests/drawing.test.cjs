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
  const { ms } = await draw(1000, true);
  assert.ok(ms > 700 && ms < 1000, `${ms} ms`);

  // timers of 90 ms, as in a busy browser
  const { setTimeout } = globalThis;
  t.mock.method(globalThis, "setTimeout", (callback) => setTimeout(callback, 90));
  const slow = await draw(1000, true);
  assert.ok(slow.ms > 600 && slow.ms < 1000, `${slow.ms} ms`);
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
