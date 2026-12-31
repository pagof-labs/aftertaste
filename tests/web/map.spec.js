// The map of the locations. The story test-map.zip has all the kinds of exits: see tests/map-example.cjs
import { test, expect, storyPath } from "./fixtures.js";

const getBox = (page, name) =>
  page.locator(".svelte-flow__node").filter({ has: page.locator(`.location-name button:text-is("${name}")`) });

const openMap = (page) => page.getByRole("tab", { name: "story map" }).click();

const isCentered = async (page, name) => {
  const map = await page.locator(".location-map").boundingBox();
  const box = await getBox(page, name).boundingBox();
  return Math.abs(box.x + box.width / 2 - map.x - map.width / 2) < 5;
};

const getMenu = (page) => page.locator(".location-menu");

/** Clicks the button of the menu of a location, which also closes it */
const toggleMenu = (page, name) => getBox(page, name).getByRole("button", { name: "Location menu" }).click();

/** Clicks the badge of a location, which opens its form */
const edit = (page, name) => getBox(page, name).locator(".location-name button").click();

const choose = async (page, name, item) => {
  await toggleMenu(page, name);
  await getMenu(page).getByRole("button", { name: item }).click();
};

test.beforeEach(async ({ builder, page }) => {
  await builder.start("test-map.zip");
  await openMap(page);
  await expect(getBox(page, "hall")).toBeVisible();
});

test("the map does not move when the font of the icons arrives", async ({ builder, page }) => {
  let sendFont;
  const wait = new Promise((resolve) => (sendFont = resolve));
  await page.route(/bootstrap-icons.*\.woff/, async (route) => {
    await wait;
    await route.continue();
  });
  // the load event waits for the font too, because the panel of the story has icons before a story is open
  await builder.start("test-map.zip", { waitUntil: "domcontentloaded" });
  await openMap(page);
  await expect(getBox(page, "hall")).toBeVisible();
  const isLoaded = () => page.evaluate(() => document.fonts.check("1em bootstrap-icons"));
  const getMap = () => page.locator(".location-map").boundingBox();
  expect(await isLoaded()).toBe(false);
  const before = await getMap();
  sendFont();
  await expect.poll(isLoaded).toBe(true);
  expect(await getMap()).toEqual(before);
});

test("the map starts from the ground, with the adjacent layers faded", async ({ page }) => {
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 0");
  await expect(getBox(page, "hall")).toHaveClass(/location-current/);
  await expect(getBox(page, "landing")).toHaveClass(/location-adjacent/);
  // those two layers away are shown only with a preference
  await expect(getBox(page, "attic")).toHaveCount(0);
  await expect(getBox(page, "crypt")).toHaveCount(0);
  await expect(page.getByLabel("hall north to garden, and back south")).toBeAttached();
  // the other layers have only their boxes
  await expect(getBox(page, "bedroom")).toHaveClass(/location-adjacent/);
  await expect(page.getByLabel("landing east to bedroom")).toHaveCount(0);
  // a curve to another layer is also over the boxes
  await expect(page.locator(".exit-over")).toHaveCount(1);
});

test("the layer above is over the current one, and the layer below is under it", async ({ page }) => {
  const getZ = (id) => getBox(page, id).evaluate((element) => Number(element.style.zIndex));
  const [below, current, above] = [await getZ("cellar"), await getZ("hall"), await getZ("landing")];
  expect(below).toBeLessThan(current);
  expect(above).toBeGreaterThan(current);
});

test("only the one-way exits have arrows, one for each status", async ({ page }) => {
  const getArrows = (label) => page.getByLabel(label).locator("polygon");
  await expect(getArrows("study northeast to gallery")).toHaveCount(2);
  await expect(getArrows("pond south to kitchen")).toHaveCount(1);
  await expect(getArrows("forest north to forest")).toHaveCount(1);
  await expect(page.getByLabel("forest north to forest").locator("circle:not(.area)")).toHaveCount(1);
  await expect(getArrows("hall north to garden, and back south")).toHaveCount(0);
});

test("the arrow of a highlighted line is wider", async ({ page }) => {
  const arrows = page.getByLabel("study northeast to gallery").locator("polygon");
  const getPoints = () => arrows.evaluateAll((items) => items.map((item) => item.getAttribute("points")));
  const [dusty, clean] = await getPoints();
  await getBox(page, "study").getByText("dusty").hover();
  await expect(arrows.first()).not.toHaveAttribute("points", dusty);
  expect((await getPoints())[1]).toBe(clean);
});

test("up and down change the layer", async ({ page }) => {
  await openExit(page, "hall", "Edit exit up");
  await getExitForm(page).getByRole("button", { name: "Go to" }).click();
  await expect(getExitForm(page)).toHaveCount(0);
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 1");
  await expect(getBox(page, "landing")).toHaveClass(/location-current/);
  await expect(getBox(page, "attic")).toHaveClass(/location-adjacent/);
  await expect(getBox(page, "cellar")).toHaveCount(0);
  await expect(getBox(page, "crypt")).toHaveCount(0);

  await page.getByRole("button", { name: "Layer above" }).click();
  await expect(page.getByRole("button", { name: "Layer above" })).toBeDisabled();
  await expect(getBox(page, "attic")).toHaveClass(/location-current/);
});

test("a click on a stub goes to its destination", async ({ page }) => {
  // from the center the hall would leave its place to the cellar, which has a stub in the same point, under the mouse
  await page.getByRole("button", { name: "Fit View" }).click();
  await getBox(page, "hall").getByRole("button", { name: "down to cellar" }).click();
  await expect(page.getByTestId("map-layer")).toHaveText("Layer -1");
  await expect(getBox(page, "cellar")).toHaveClass(/location-current/);
  await expect(getExitForm(page)).toHaveCount(0);
  await expect(page.locator(".connected")).toHaveCount(0);

  await getBox(page, "cellar").getByRole("button", { name: "up to hall" }).press("Enter");
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 0");
});

/** A point of a line of the map, as a part of its length from the start */
const getPoint = (page, label, part) =>
  page
    .getByLabel(label)
    .locator(".area")
    .evaluateAll((areas, part) => {
      const lengths = areas.map((area) => area.getTotalLength());
      const total = lengths.reduce((a, b) => a + b);
      const index = part * total < lengths[0] ? 0 : 1;
      const area = areas[index];
      const { x, y } = area.getPointAtLength(part * total - (index ? lengths[0] : 0)).matrixTransform(area.getScreenCTM());
      return { x, y };
    }, part);

test("each half of a line leads to the location at the other end", async ({ page }) => {
  const label = "garden west to forest, and back east";
  const near = await getPoint(page, label, 0.25);
  await page.mouse.move(near.x, near.y);
  await expect(getBox(page, "forest").locator(".connected")).toBeVisible();
  await expect(page.locator(".connected")).toHaveCount(1);
  const far = await getPoint(page, label, 0.75);
  await page.mouse.move(far.x, far.y);
  await expect(getBox(page, "garden").locator(".connected")).toBeVisible();
  await expect(page.locator(".connected")).toHaveCount(1);
  await page.getByTestId("map-layer").hover();
  await expect(page.locator(".connected")).toHaveCount(0);
});

test("a click on a line goes to its destination, in the same layer and in another one", async ({ page }) => {
  const oneWay = await getPoint(page, "pond south to kitchen", 0.3);
  await page.mouse.click(oneWay.x, oneWay.y);
  await expect.poll(() => isCentered(page, "kitchen")).toBe(true);
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 0");
  await expect(page.locator(".exit [role=button]:focus")).toHaveCSS("outline-style", "none");

  const down = await getPoint(page, "kitchen south to cellar, and back east", 0.2);
  await page.mouse.click(down.x, down.y);
  await expect(page.getByTestId("map-layer")).toHaveText("Layer -1");
  await expect.poll(() => isCentered(page, "cellar")).toBe(true);
});

test("a stub has an arrow only if there is no way back", async ({ page }) => {
  const getArrow = (name) => getBox(page, name).getByRole("button", { name: "up to landing" }).locator("polygon");
  await expect(getBox(page, "hall").getByRole("button", { name: "up to landing" })).toBeVisible();
  await expect(page.locator(".stub polygon")).toHaveCount(0);
  // the way back to the island replaces the one to the hall
  await openExit(page, "island", "Add exit up");
  await getExitForm(page).getByLabel("Target location").selectOption({ label: "landing" });
  await getExitForm(page).getByRole("button", { name: "Save" }).click();
  await expect(getArrow("hall")).toHaveCount(1);
  await expect(getBox(page, "island").getByRole("button", { name: "up to landing" })).toBeVisible();
  await expect(getArrow("island")).toHaveCount(0);
});

test("the map starts from the location of the main character, without a flash", async ({ page }) => {
  const map = await page.locator(".location-map").boundingBox();
  const box = await getBox(page, "hall").boundingBox();
  expect(await isCentered(page, "hall")).toBe(true);
  expect(Math.abs(box.y + box.height / 2 - map.y - map.height / 2)).toBeLessThan(5);
  expect(box.width / page.viewportSize().width).toBeCloseTo(0.12, 2);
  await expect(page.locator(".flash")).toHaveCount(0);
});

test("the buttons of the map are under those of the layers, on the right", async ({ page }) => {
  const getPlace = async (locator) => {
    const { x, y, width, height } = await locator.boundingBox();
    return { top: y, right: x + width, bottom: y + height };
  };
  const panel = await getPlace(page.locator(".svelte-flow__panel.top.right > div").first());
  const layer = await getPlace(page.getByTestId("map-layer"));
  const others = await getPlace(page.getByLabel("Other layers"));
  const buttons = await getPlace(page.getByTestId("svelte-flow__controls"));
  expect(others.top).toBeGreaterThanOrEqual(layer.bottom);
  expect(buttons.top).toBeGreaterThan(panel.bottom);
  expect(buttons.right).toBeCloseTo(panel.right, 0);
});

test("the view can fit all the visible layers, or only the current one", async ({ page }) => {
  await page.getByRole("button", { name: "Layer above" }).click();
  const getWidth = async () => (await getBox(page, "landing").boundingBox()).width;
  await page.getByRole("button", { name: "Fit View" }).click();
  await expect(getBox(page, "island")).toBeInViewport({ ratio: 0.99 });
  const width = await getWidth();
  await page.getByRole("button", { name: "Fit Layer" }).click();
  await expect.poll(getWidth).toBeGreaterThan(width);
  for (const id of ["landing", "bedroom", "tower"]) await expect(getBox(page, id)).toBeInViewport({ ratio: 0.99 });
});

test("the other layers can be hidden, except where an exit leads", async ({ page }) => {
  await page.getByLabel("Other layers").uncheck();
  await expect(getBox(page, "bedroom")).toHaveCount(0);
  for (const id of ["landing", "tower", "cellar", "cave"]) await expect(getBox(page, id)).toBeVisible();
});

test("a status highlights its exits and the connected locations", async ({ page }) => {
  const status = getBox(page, "library").getByText("lit", { exact: true });
  await status.hover();
  await expect(status).toHaveCSS("color", "rgb(0, 0, 0)");
  await expect(status).toHaveCSS("background-color", "rgb(239, 124, 57)");
  // its location has the same color
  const [box, mark] = [".location-box", ".spot-mark"].map((part) => getBox(page, "library").locator(part).first());
  await expect(box).toHaveCSS("border-color", "rgb(239, 124, 57)");
  await expect(mark).toHaveCSS("background-color", "rgb(239, 124, 57)");
  await expect(page.locator(".svelte-flow__edges .highlighted").first()).toBeAttached();
  // the lines of the other two statuses to the gallery
  await expect(page.locator(".svelte-flow__edges .highlighted path.dimmed")).toHaveCount(2);
  for (const id of ["study", "gallery", "hall"]) await expect(getBox(page, id).locator(".connected")).toBeVisible();
  await expect(getBox(page, "pond").locator(".connected")).toHaveCount(0);
  await page.getByTestId("map-layer").hover();
  await expect(page.locator(".connected")).toHaveCount(0);
  await expect(page.locator(".svelte-flow__edges .dimmed")).toHaveCount(0);
  await expect(box).toHaveCSS("border-color", "rgb(108, 117, 125)");
  await expect(mark).toHaveCSS("background-color", "rgb(108, 117, 125)");
});

test("up and down have a line for each status, and highlight their destination", async ({ page }) => {
  const library = getBox(page, "library");
  const stub = library.getByRole("button", { name: "up to tower" });
  const [lit, burnt] = [0, 1].map((index) => stub.locator(".stub-line").nth(index));
  await library.getByText("lit", { exact: true }).hover();
  await expect(lit).toHaveClass(/highlighted/);
  await expect(burnt).toHaveClass(/dimmed/);

  await burnt.hover();
  // all the lines to the same location are highlighted together
  for (const line of [lit, burnt]) await expect(line.locator("path")).toHaveCSS("stroke-width", "4px");
  await expect(getBox(page, "tower").locator(".connected")).toBeVisible();
  await expect(page.locator(".connected")).toHaveCount(1);
  await expect(page.locator(".svelte-flow__edges .dimmed")).toHaveCount(0);
});

test("what is highlighted is over all the layers, until the mouse leaves it", async ({ page }) => {
  const getZ = (locator) => locator.evaluate((element) => Number(getComputedStyle(element).zIndex));
  const wrapper = (label) => page.locator(".svelte-flow__edge-wrapper").filter({ has: page.getByLabel(label) });
  const [hall, kitchen, bedroom] = ["hall", "kitchen", "bedroom"].map((name) => getBox(page, name));
  const label = "hall east to kitchen, and back west";
  const line = wrapper(label);
  const getAll = async () => [await getZ(line), await getZ(hall), await getZ(kitchen)];
  const before = await getAll();
  const highest = await getZ(bedroom);
  for (const z of before) expect(z).toBeLessThan(highest);

  const { x, y } = await getPoint(page, label, 0.25);
  await page.mouse.move(x, y);
  await expect(kitchen.locator(".connected")).toBeVisible();
  const [lineZ, hallZ, kitchenZ] = await getAll();
  expect(lineZ).toBeGreaterThan(highest);
  expect(hallZ).toBeGreaterThan(lineZ); // its spots can still be clicked
  expect(kitchenZ).toBeGreaterThan(hallZ);
  await page.getByTestId("map-layer").hover();
  await expect.poll(getAll).toEqual(before);

  // the lines of a status are also over the boxes where they lead
  await getBox(page, "library").getByText("lit", { exact: true }).hover();
  const tower = getBox(page, "tower");
  await expect(tower.locator(".connected")).toBeVisible();
  await expect(tower).toHaveCSS("opacity", "1"); // also if it is on another layer
  expect(await getZ(wrapper("library north to gallery"))).toBeGreaterThan(await getZ(tower));

  // and so is up
  await hall.getByRole("button", { name: "up to landing" }).hover();
  await expect(page.locator(".raised-stubs .stub-line")).toHaveCount(1);
  expect(await getZ(page.locator(".raised-stubs"))).toBeGreaterThan(await getZ(getBox(page, "landing")));
  await page.getByTestId("map-layer").hover();
  await expect(page.locator(".raised-stubs")).toHaveCount(0);
  await expect.poll(getAll).toEqual(before);
});

test("the tooltips are not the native ones, and that of a line is next to the mouse", async ({ page }) => {
  const tooltip = page.getByRole("tooltip");
  await expect(page.locator(".location-map").locator("[title], title")).toHaveCount(0);
  const spot = getBox(page, "hall").getByRole("button", { name: "Edit exit north" });
  await spot.hover();
  await expect(tooltip).toHaveText("Edit exit north");
  await spot.click();
  await expect(getExitForm(page)).toBeVisible();
  await expect(tooltip).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Zoom Out" }).hover();
  await expect(tooltip).toHaveText("Zoom Out");

  const { x, y } = await getPoint(page, "pond south to kitchen", 0.3);
  await page.mouse.move(x, y);
  await expect(tooltip).toHaveText("south to kitchen");
  const box = await tooltip.boundingBox();
  expect(Math.abs(box.x + box.width / 2 - x)).toBeLessThan(5);
  expect(Math.abs(box.y + box.height - y)).toBeLessThan(15);

  // a name which is not cut has none
  await getBox(page, "pond").locator(".location-name button").hover();
  await expect(tooltip).toHaveCount(0);
  await page.waitForTimeout(800); // more than the delay
  await expect(tooltip).toHaveCount(0);
});

test("a box which was dragged stays there, also in the saved story", async ({ builder, page }, testInfo) => {
  await builder.expectNoChanges();
  const box = getBox(page, "island");
  const getTransform = () => box.evaluate((element) => element.style.transform);
  const before = await getTransform();
  const { x, y } = await box.boundingBox();
  await page.mouse.move(x + 60, y + 30);
  await page.mouse.down();
  await page.mouse.move(x + 113, y - 27, { steps: 5 });
  await page.mouse.up();
  const after = await getTransform();
  expect(after).not.toBe(before);
  // on the grid
  const position = after.match(/-?[\d.]+(?=px)/g).map(Number);
  expect(position.map((value) => Math.abs(value % 20))).toEqual([0, 0]);
  await expect(builder.saveZipButton).toBeVisible();
  await expect(builder.modal).toBeHidden();
  await page.getByRole("button", { name: "Layer above" }).click();
  await page.getByRole("button", { name: "Layer below" }).click();
  expect(await getTransform()).toBe(after);

  await builder.reload(testInfo);
  await openMap(page);
  await expect(box).toBeVisible();
  expect(await getTransform()).toBe(after);
});

/** Draws a rectangle with Shift, around some boxes and nothing else */
const select = async (page, names) => {
  const boxes = await Promise.all(names.map((name) => getBox(page, name).boundingBox()));
  const left = Math.min(...boxes.map(({ x }) => x)) - 10;
  const top = Math.min(...boxes.map(({ y }) => y)) - 10;
  await page.keyboard.down("Shift");
  await page.mouse.move(left, top);
  await page.mouse.down();
  await page.mouse.move(
    Math.max(...boxes.map(({ x, width }) => x + width)) + 10,
    Math.max(...boxes.map(({ y, height }) => y + height)) + 10,
    { steps: 5 }
  );
  await page.mouse.up();
  await page.keyboard.up("Shift");
};

test("many locations are selected with Shift, and dragged together", async ({ builder, page }, testInfo) => {
  await page.getByRole("button", { name: "Fit Layer" }).click();
  const names = ["hall", "kitchen", "garden", "island"];
  const getPositions = () =>
    Promise.all(
      names.map((name) =>
        getBox(page, name).evaluate((element) => element.style.transform.match(/-?[\d.]+(?=px)/g).map(Number))
      )
    );
  const selected = page.locator(".svelte-flow__node.selected");
  const group = page.locator(".svelte-flow__selection-wrapper");
  // the view is still until the end: wait for the animation of the button, if any
  let last;
  await expect
    .poll(async () => {
      const box = JSON.stringify(await getBox(page, "hall").boundingBox());
      const isStill = box === last;
      last = box;
      return isStill;
    })
    .toBe(true);
  const view = await page.locator(".svelte-flow__viewport").getAttribute("style");
  const before = await getPositions();

  await select(page, ["hall", "kitchen"]);
  await expect(selected).toHaveCount(2); // not those of the other layers, which are in the same place
  expect(await page.locator(".svelte-flow__viewport").getAttribute("style")).toBe(view);
  expect(await page.evaluate(() => getSelection().toString())).toBe("");
  await builder.expectNoChanges();

  // the arrows do not move them, because it would not be saved
  await page.keyboard.press("ArrowDown");
  expect(await getPositions()).toEqual(before);

  const { x, y, width, height } = await group.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + 33, y + height / 2 + 47, { steps: 5 });
  await page.mouse.up();
  await expect(builder.saveZipButton).toBeVisible();
  const after = await getPositions();
  const shift = [after[0][0] - before[0][0], after[0][1] - before[0][1]];
  expect(shift[0]).toBeGreaterThan(0);
  expect(shift[1]).toBeGreaterThan(0);
  for (const value of shift) expect(value % 20).toBe(0);
  expect(after[1]).toEqual([before[1][0] + shift[0], before[1][1] + shift[1]]);
  expect(after.slice(2)).toEqual(before.slice(2));
  await expect(selected).toHaveCount(2); // they can be dragged again

  await page.keyboard.press("Escape");
  await expect(selected).toHaveCount(0);
  await expect(group).toHaveCount(0);

  await builder.reload(testInfo);
  await openMap(page);
  await expect(getBox(page, "hall")).toBeVisible();
  expect(await getPositions()).toEqual(after);
});

test("a click deselects the locations, and does not select one", async ({ page }) => {
  await page.getByRole("button", { name: "Fit Layer" }).click();
  await page.waitForTimeout(500);
  const selected = page.locator(".svelte-flow__node.selected");
  await getBox(page, "island").locator(".location-box").click({ position: { x: 60, y: 60 } });
  await expect(selected).toHaveCount(0);

  await select(page, ["hall", "kitchen"]);
  await expect(selected).toHaveCount(2);
  await page.locator(".svelte-flow__selection-wrapper").click();
  await expect(selected).toHaveCount(0);

  await select(page, ["hall", "kitchen"]);
  await expect(selected).toHaveCount(2);
  await getBox(page, "island").getByRole("button", { name: "Location menu" }).click();
  await expect(getMenu(page)).toBeVisible();
  await expect(selected).toHaveCount(0);
  await page.keyboard.press("Escape");

  await select(page, ["hall", "kitchen"]);
  await expect(selected).toHaveCount(2);
  await page.getByRole("button", { name: "Layer above" }).click();
  await page.getByRole("button", { name: "Layer below" }).click();
  await expect(selected).toHaveCount(0);
});

test("a location can be moved to another layer, also in the saved story", async ({ builder, page }, testInfo) => {
  await builder.expectNoChanges();
  await choose(page, "island", "Move up one layer");
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 1");
  await expect(getBox(page, "island")).toHaveClass(/location-current/);
  await expect(getBox(page, "island")).toBeInViewport({ ratio: 0.99 });
  await expect(getMenu(page)).toHaveCount(0);

  await builder.reload(testInfo);
  await openMap(page);
  await expect(getBox(page, "island")).toHaveClass(/location-adjacent/);
  await page.getByRole("button", { name: "Layer above" }).click();
  await choose(page, "island", "Move down one layer");
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 0");
  await expect(getBox(page, "island")).toHaveClass(/location-current/);
});

test("a location which is moved to a taken place goes next to it", async ({ page }) => {
  await choose(page, "hall", "Move up one layer");
  await expect(getBox(page, "landing")).toHaveClass(/location-current/);
  await expect(getBox(page, "hall")).toHaveClass(/location-current/);
  // the main character is there
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 0");
  const [hall, landing] = [await getBox(page, "hall").boundingBox(), await getBox(page, "landing").boundingBox()];
  const isApart = Math.abs(hall.x - landing.x) >= hall.width || Math.abs(hall.y - landing.y) >= hall.height;
  expect(isApart).toBe(true);
});

test("a location can be moved to a new layer", async ({ page }) => {
  await page.getByRole("button", { name: "Layer above" }).click();
  await page.getByRole("button", { name: "Layer above" }).click();
  await choose(page, "attic", "Move up one layer");
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 3");
  await expect(page.getByRole("button", { name: "Layer above" })).toBeDisabled();
  await expect(getBox(page, "attic")).toHaveClass(/location-current/);
});

test("the menu of a location can be closed, and only the current layer has it", async ({ page }) => {
  const ways = [
    () => page.keyboard.press("Escape"),
    () => toggleMenu(page, "hall"),
    () => getBox(page, "kitchen").locator(".location-box").click(),
    () => page.getByTestId("map-layer").click(),
    () => page.getByRole("button", { name: "Layer above" }).click(),
  ];
  for (const close of ways) {
    await toggleMenu(page, "hall");
    await expect(getMenu(page)).toBeInViewport({ ratio: 0.99 });
    await close();
    await expect(getMenu(page)).toHaveCount(0);
  }
  await expect(getBox(page, "landing").locator(".menu-button")).toBeVisible();
  await expect(getBox(page, "hall").locator(".menu-button")).toBeHidden();
});

test("the badge of a location opens its form, and the map shows what is saved", async ({ builder, page }) => {
  // a click on the box does nothing
  await getBox(page, "island").click();
  await expect(builder.modal).toBeHidden();
  await edit(page, "island");
  await builder.waitForModal();
  await builder.modal.getByLabel("Unique name").fill("big.rock");
  await (await builder.openStatus("initial", "Directions"))
    .locator("#directionLocation_W")
    .selectOption({ label: "garden" });
  await builder.save();
  await expect(getBox(page, "big rock")).toBeVisible();
  await expect(getBox(page, "island")).toHaveCount(0);
  await expect(page.getByLabel("big rock west to garden, and back east")).toBeAttached();
});

test("the badge of a protected location has its own color and tooltip", async ({ builder, page }) => {
  const badge = getBox(page, "island").locator(".location-name button");
  await expect(badge).not.toHaveClass(/protected/);
  await edit(page, "island");
  await builder.waitForModal();
  await builder.modal.getByLabel("Protected").check();
  await builder.save();
  await expect(builder.modal).toBeHidden();
  await page.mouse.move(0, 0);
  await expect(badge).toHaveCSS("color", "rgb(255, 214, 10)");
  await expect(page.locator(".location-map").locator("[title], title")).toHaveCount(0);
  await badge.hover();
  await expect(page.getByRole("tooltip")).toHaveText("protected entity");
});

test("the verb of an exit is on a badge next to its spot, in the statuses which require it", async ({ builder, page }) => {
  const setVerb = async (name, status, direction, verb) => {
    await edit(page, name);
    await builder.waitForModal();
    await (await builder.openStatus(status, "Directions"))
      .locator(`#directionVerb_${direction}`)
      .selectOption({ label: verb });
    await builder.save();
  };
  const library = getBox(page, "library");
  await expect(page.locator(".verb")).toHaveCount(0);
  await setVerb("library", "lit", "N", "fly");
  const badge = library.getByRole("note", { name: "north requires fly (lit)" });
  await expect(badge).toHaveText("fly");
  await expect(badge.locator(".verb-status")).toHaveCSS("background-color", "rgb(239, 124, 57)");
  // above the box
  const [verb, box] = [await badge.boundingBox(), await library.locator(".location-box").boundingBox()];
  expect(verb.y + verb.height).toBeLessThan(box.y);

  await library.getByText("lit", { exact: true }).hover();
  await expect(badge).not.toHaveClass(/dimmed/);
  await library.getByText("burnt", { exact: true }).hover();
  await expect(badge).toHaveClass(/dimmed/);

  // after the stub
  await setVerb("library", "lit", "U", "fly");
  await expect(library.getByRole("note", { name: "up requires fly (lit)" })).toBeVisible();
  await expect(page.locator(".location-current .verb").filter({ hasText: "fly" }).first()).toBeVisible();

  await page.getByRole("button", { name: "Layer above" }).click();
  await expect(badge).toBeHidden();
});

test("a location which is created or deleted is on the map at once", async ({ builder, page, dialogs }) => {
  await builder.openFolders();
  await builder.add("location", "locations");
  await builder.modal.getByLabel("Unique name").fill("desert");
  await builder.save();
  await openMap(page);
  // it is outside of what was visible
  await expect(getBox(page, "desert")).toBeInViewport({ ratio: 0.99 });

  await edit(page, "desert");
  await builder.waitForModal();
  dialogs.expect(/desert/);
  await builder.modal.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(getBox(page, "desert")).toHaveCount(0);
});

test("another story has its own map, from its ground layer", async ({ builder, page }) => {
  await page.getByRole("button", { name: "Layer above" }).click();
  await builder.chooseStory(storyPath("test.zip"));
  await expect(getBox(page, "toolshed")).toBeVisible();
  await expect(getBox(page, "hall")).toHaveCount(0);
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 0");
  // its positions were not in the file, but nothing has to be saved
  await builder.expectNoChanges();
});

const getExitForm = (page) => page.getByRole("dialog");
/** The name of a new location, in the form of an exit */
const getNameField = (page) => getExitForm(page).getByRole("textbox", { name: "New location" });
const openExit = async (page, name, label) => {
  await getBox(page, name).getByRole("button", { name: label, exact: true }).click();
  await expect(getExitForm(page)).toBeInViewport({ ratio: 0.99 });
};
const typeName = async (page, name) => {
  await getExitForm(page).getByLabel("Target location").selectOption({ label: "New location…" });
  await expect(getNameField(page)).toBeFocused();
  await getNameField(page).fill(name);
};

test("a free spot creates a location in its direction, in the same folder", async ({ builder, page }, testInfo) => {
  await openExit(page, "island", "Add exit east");
  await expect(getNameField(page)).toHaveCount(0);
  await typeName(page, "reef");
  await getNameField(page).press("Enter");
  await expect(getExitForm(page)).toHaveCount(0);
  await expect(getBox(page, "reef")).toBeInViewport({ ratio: 0.99 });
  await expect(page.getByLabel("island east to reef, and back west")).toBeAttached();

  await builder.reload(testInfo);
  await openMap(page);
  await expect(page.getByLabel("island east to reef, and back west")).toBeAttached();
  const getFolder = async (name) => {
    await edit(page, name);
    await builder.waitForModal();
    const folder = await builder.modal.getByLabel("Folder").inputValue();
    await builder.close();
    return folder;
  };
  expect(await getFolder("reef")).toBe(await getFolder("island"));
});

test("a name which is already used is refused, and can be corrected", async ({ page, dialogs }) => {
  await openExit(page, "island", "Add exit east");
  dialogs.expect(/already exists/);
  await typeName(page, "hall");
  await getNameField(page).press("Enter");
  const location = getExitForm(page).getByLabel("Target location");
  await location.selectOption({ label: 'Rename "hall"…' });
  await getNameField(page).fill("reef");
  await getExitForm(page).getByRole("button", { name: "Save" }).click();
  await expect(getBox(page, "reef")).toBeVisible();
});

test("the exit of a spot is edited in one status, and can be removed", async ({ page }) => {
  await openExit(page, "library", "Edit exit west");
  const status = getExitForm(page).getByLabel("Status");
  // the initial status has no exit there
  await expect(status.locator("option:checked")).toHaveText("lit → study");
  await status.selectOption({ label: "burnt" });
  await getExitForm(page).getByLabel("Target location").selectOption({ label: "study" });
  await getExitForm(page).getByLabel("Verb").selectOption({ label: "fly" });
  await expect(getExitForm(page).getByRole("alert")).toHaveCount(0);
  await getExitForm(page).getByRole("button", { name: "Save" }).click();
  await expect(getExitForm(page)).toHaveCount(0);
  await expect(getBox(page, "library").getByRole("note", { name: "west requires fly (burnt)" })).toBeVisible();

  // the other statuses have not changed
  await openExit(page, "library", "Edit exit west");
  await expect(getExitForm(page).getByLabel("Status").locator("option")).toHaveText(
    ["initial", "lit → study", "burnt → study", "ruined"],
  );

  await openExit(page, "pond", "Edit exit south");
  await getExitForm(page).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByLabel("pond south to kitchen")).toHaveCount(0);
});

test("the form of an exit warns if the way back replaces another exit", async ({ page }) => {
  await openExit(page, "island", "Add exit north");
  await getExitForm(page).getByLabel("Target location").selectOption({ label: "garden" });
  await expect(getExitForm(page).getByRole("alert")).toHaveText(
    "The way back replaces garden → south, which leads to hall",
  );
  await getExitForm(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByLabel(/island north to garden, and back south|garden south to island, and back north/)).toBeAttached();
});

test("direction feedback: a free spot can have only that, and it can be removed", async ({ page }) => {
  const feedback = getExitForm(page).getByLabel("Feedback");
  const click = (name) => getExitForm(page).getByRole("button", { name, exact: true }).click();
  await openExit(page, "island", "Add exit north");
  await feedback.fill("Only water.");
  await click("Save");
  await expect(getExitForm(page)).toHaveCount(0);

  await openExit(page, "island", "Add exit north");
  await expect(feedback).toHaveValue("Only water.");
  await click("Remove");
  await expect(getExitForm(page)).toHaveCount(0);
  await openExit(page, "island", "Add exit north");
  await expect(feedback).toHaveValue("");
});

test("the spots up and down create a location on another layer", async ({ page }) => {
  await openExit(page, "island", "Add exit up");
  await typeName(page, "cloud");
  await getNameField(page).press("Enter");
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 1");
  await expect(getBox(page, "cloud")).toHaveClass(/location-current/);
});

test("the form of an exit goes to its location, in the same layer too", async ({ page }) => {
  await openExit(page, "kitchen", "Edit exit east");
  const goTo = getExitForm(page).getByRole("button", { name: "Go to" });
  await getExitForm(page).getByLabel("Target location").selectOption({ label: "pond" });
  await expect(goTo).toBeDisabled();
  await getExitForm(page).getByLabel("Target location").selectOption({ label: "pantry" });
  await getExitForm(page).getByLabel("Status").selectOption({ label: "flooded → boat" });
  await goTo.click();
  await expect(getExitForm(page)).toHaveCount(0);
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 0");
  await expect.poll(() => isCentered(page, "boat")).toBe(true);

  await openExit(page, "boat", "Add exit east");
  await expect(goTo).toHaveCount(0);
});

test("an exit up is a line if it leads to the same layer", async ({ page }) => {
  await openExit(page, "island", "Add exit up");
  await getExitForm(page).getByLabel("Target location").selectOption({ label: "boat" });
  await getExitForm(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByLabel(/island up to boat, and back down|boat down to island, and back up/)).toBeAttached();
  await expect(getBox(page, "island").getByRole("button", { name: "up to boat" })).toHaveCount(0);
});

test("the form of an exit can be closed without saving", async ({ builder, page }) => {
  const ways = [
    () => getExitForm(page).getByRole("button", { name: "Close" }).click(),
    () => getBox(page, "hall").getByRole("button", { name: "Edit exit north" }).click(),
    () => page.keyboard.press("Escape"),
    () => page.getByRole("button", { name: "Layer above" }).click(),
  ];
  for (const close of ways) {
    await openExit(page, "hall", "Edit exit north");
    await getExitForm(page).getByLabel("Target location").selectOption({ label: "pond" });
    await close();
    await expect(getExitForm(page)).toHaveCount(0);
  }
  await builder.expectNoChanges();
});

const showOnMap = (builder) => builder.modal.getByRole("button", { name: "Go to", exact: true }).click();

/** Checks that the map shows a location, whose box flashes only for a while */
async function expectShown(page, name, layer) {
  await expect(getBox(page, name).locator(".flash")).toBeAttached();
  await expect(page.getByTestId("map-layer")).toHaveText(`Layer ${layer}`);
  await expect(getBox(page, name)).toHaveClass(/location-current/);
  expect(await isCentered(page, name)).toBe(true);
  const { width } = await getBox(page, name).boundingBox();
  expect(width / page.viewportSize().width).toBeCloseTo(0.12, 2);
  await expect(page.locator(".flash")).toHaveCount(0);
  expect(await isCentered(page, name)).toBe(true);
}

test("show on map: the form of a location opens the map, also the first time", async ({ builder, page }) => {
  await builder.start("test-map.zip"); // here the map was never opened
  await builder.openFolders();
  await builder.edit("cellar");
  await showOnMap(builder);
  await expect(builder.modal).toBeHidden();
  await expect(page.getByRole("tab", { name: "story map" })).toHaveAttribute("aria-selected", "true");
  await expectShown(page, "cellar", -1);
});

test("show on map: the open map goes to the location, also twice", async ({ builder, page }) => {
  for (let count = 0; count < 2; count++) {
    await edit(page, "hall");
    await builder.waitForModal();
    await page.evaluate(() => document.querySelector('[aria-label="Layer above"]').click()); // under the form
    await expect(page.getByTestId("map-layer")).toHaveText("Layer 1");
    await showOnMap(builder);
    await expectShown(page, "hall", 0);
  }
});

test("show on map: a button goes to the location of the main character", async ({ page }) => {
  const button = page.getByRole("button", { name: "Center on Main Character" });
  await expect(button.locator("i.bi-person-arms-up")).toBeVisible();
  await page.getByRole("button", { name: "Layer above" }).click();
  await page.getByRole("button", { name: "Fit View" }).click();
  await button.click();
  await expectShown(page, "hall", 0);
});

test("show on map: unsaved changes are lost only after a confirmation", async ({ builder, page, dialogs }) => {
  await builder.openFolders();
  await builder.edit("cellar");
  await builder.modal.getByLabel("Unique name").fill("changed");
  dialogs.expect(/unsaved changes/, false);
  await showOnMap(builder);
  await expect(builder.modal).toBeVisible();
  await expect(builder.modal.getByLabel("Unique name")).toHaveValue("changed");
  await expect(page.getByRole("tab", { name: "story entity folders" })).toHaveAttribute("aria-selected", "true");
  dialogs.expect(/unsaved changes/);
  await showOnMap(builder);
  await expectShown(page, "cellar", -1);
});

test("show on map: only for what is on the map", async ({ builder, page }) => {
  await builder.openFolders();
  const button = builder.modal.getByRole("button", { name: "Go to", exact: true });
  await builder.edit("cellar");
  await expect(button).toBeVisible();
  await builder.close();
  for (const type of ["location", "thing"]) {
    await page.evaluate((type) => document.getElementById("builderEditor").edit("", type, {}), type);
    await builder.waitForModal();
    await expect(builder.modal.getByText(`New ${type}`, { exact: true })).toBeVisible();
    await expect(button).toHaveCount(0);
    await builder.close();
  }
});

test("the destination flashes after a click on a line, on a stub and on the button of the form", async ({ page }) => {
  const expectFlash = async (name) => {
    await expect(getBox(page, name).locator(".flash")).toBeAttached();
    await expect(page.locator(".flash")).toHaveCount(0);
  };
  const line = await getPoint(page, "pond south to kitchen", 0.3);
  await page.mouse.click(line.x, line.y);
  const flash = page.locator(".flash-line");
  await expect(page.getByLabel("pond south to kitchen").locator(".flash-line")).toBeAttached();
  await expect(flash).toHaveCount(1);
  await expectFlash("kitchen");
  await expect(flash).toHaveCount(0);
  await getBox(page, "hall").getByRole("button", { name: "down to cellar" }).click();
  await expect(getBox(page, "cellar").locator(".stubs .flash-line")).toHaveCount(1); // up, which is the way back
  await expectFlash("cellar");
  await openExit(page, "cellar", "Edit exit up");
  await getExitForm(page).getByRole("button", { name: "Go to" }).click();
  await expectFlash("hall");
});

test("the lines have a square at their ends on another layer", async ({ page }) => {
  const getStubMarks = (name) => getBox(page, name).locator(".stubs .end-mark");
  await expect(getStubMarks("hall")).toHaveCount(2); // up and down
  await expect(getStubMarks("library")).toHaveCount(2); // the two lines up have only one
  await expect(getStubMarks("garden")).toHaveCount(0);
  const marks = page.locator(".svelte-flow__edge:not(.exit-over) .end-mark");
  await expect(marks).toHaveCount(1);
  await expect(marks).toHaveCSS("fill", "rgb(108, 117, 125)");
  await getBox(page, "hall").getByRole("button", { name: "up to landing" }).hover();
  await expect(page.locator(".raised-stubs .end-mark")).toHaveCSS("fill", "rgb(248, 249, 250)");
});

test("a location shows the main character, and the list of all its characters", async ({ builder, page }) => {
  await expect(getBox(page, "hall").locator(".character")).toHaveText(["hero"]);
  await expect(getBox(page, "hall").getByRole("button", { name: "Characters", exact: true })).toHaveCount(0); // only the hero
  await builder.start("test-presence.zip");
  await openMap(page);
  const badges = page.locator(".svelte-flow__node .character");
  await expect(badges).toHaveText(["hero"]);
  await expect(badges.locator("i.bi-person-arms-up")).toBeVisible();
  const button = page.getByRole("button", { name: "Characters", exact: true });
  await expect(button).toHaveCount(1);
  await expect(button).toHaveText("");
  await button.click();
  const list = page.getByRole("dialog", { name: /^Characters in / });
  const getItem = (name) => list.getByRole("button", { name, exact: true });
  await expect(list.locator("i.bi-person-arms-up")).toHaveCount(1);
  await expect(getItem("hero").locator("i.bi-person-arms-up")).toBeVisible();
  await expect(getItem("goblin").locator("i.bi-person-fill")).toBeVisible();
  await getItem("goblin").click();
  await builder.waitForModal();
  await expect(list).toHaveCount(0);
  await expect(builder.modal.getByLabel("Character status")).toBeVisible();
  await expect(builder.modal.locator(".offcanvas-header i.bi-person-fill")).toBeVisible();
});

test("the badge of the things opens their list, and a thing opens its form", async ({ builder, page }) => {
  const getButton = (name) => getBox(page, name).getByRole("button", { name: "Things", exact: true });
  await expect(getButton("hall")).toHaveCount(0);
  await builder.chooseStory(storyPath("test.zip"));
  const button = getButton("toolshed");
  const list = page.getByRole("dialog", { name: "Things in toolshed" });
  const ways = [
    () => page.keyboard.press("Escape"),
    () => button.click(),
    () => page.getByTestId("map-layer").click(),
    () => toggleMenu(page, "toolshed"),
  ];
  for (const close of ways) {
    await button.click();
    await expect(list).toBeInViewport({ ratio: 0.99 });
    await close();
    await expect(list).toHaveCount(0);
  }
  await button.click();
  await expect(getMenu(page)).toHaveCount(0);
  const getCenter = async (item) => {
    const { x, width } = await item.boundingBox();
    return x + width / 2;
  };
  expect(Math.abs((await getCenter(list)) - (await getCenter(getBox(page, "toolshed"))))).toBeLessThan(2);
  await list.getByRole("button", { name: "big hammer", exact: true }).click();
  await builder.waitForModal();
  await expect(builder.modal.getByLabel("Unique name")).toHaveValue("big hammer");
  await expect(list).toHaveCount(0);
});

const getSearch = (page) => page.getByRole("dialog", { name: "Search", exact: true });
const getSearchButton = (page) => page.getByRole("button", { name: "Search", exact: true });
const searchFor = async (page, text) => {
  await getSearchButton(page).click();
  await expect(getSearch(page).getByRole("searchbox")).toBeFocused();
  await getSearch(page).getByRole("searchbox").fill(text);
};

test("search: a thing is found by its name, and leads to its location or to its form", async ({ builder, page }) => {
  await builder.chooseStory(storyPath("test.zip"));
  await expect(getBox(page, "toolshed")).toBeVisible();
  await searchFor(page, "hammer");
  const search = getSearch(page);
  const badges = search.locator(".btn-entity");
  const hammer = search.getByRole("button", { name: "big hammer", exact: true });
  await expect(badges.first()).toHaveText("big hammer");
  await expect(badges.nth(1)).toHaveText("small hammer");
  await hammer.click();
  await expect(badges).toHaveText(["big hammer"]);
  const [popover, badge] = [await search.boundingBox(), await hammer.boundingBox()];
  expect(Math.abs(popover.x + popover.width / 2 - badge.x - badge.width / 2)).toBeLessThan(2);

  await search.getByRole("button", { name: "Back to the results" }).click();
  await expect(badges.nth(1)).toBeVisible();
  await hammer.click();
  await search.getByRole("button", { name: "Go to location", exact: true }).click();
  await expect(search).toHaveCount(0);
  await expect(getBox(page, "toolshed").locator(".flash")).toBeAttached();
  await expect.poll(() => isCentered(page, "toolshed")).toBe(true);

  await getSearchButton(page).click();
  await hammer.click();
  await search.getByRole("button", { name: "Edit", exact: true }).click();
  await builder.waitForModal();
  await expect(builder.modal.getByLabel("Unique name")).toHaveValue("big hammer");
  await expect(search).toHaveCount(0);
});

test("search: a thing is found by a text of its statuses, and only its badge is shown", async ({ builder, page }) => {
  await builder.chooseStory(storyPath("test.zip"));
  await expect(getBox(page, "toolshed")).toBeVisible();
  await searchFor(page, "bad crack");
  await expect(getSearch(page).locator(".btn-entity")).toHaveText(["small hammer"]);
  await expect(getSearch(page).locator(".results")).toHaveText("small hammer");
  await getSearch(page).getByRole("searchbox").fill("no such text");
  await expect(getSearch(page)).toContainText("Nothing found");
});

test("search: a location on another layer is shown", async ({ page }) => {
  await searchFor(page, "attic");
  await getSearch(page).getByRole("button", { name: "attic", exact: true }).click();
  await expect(getSearch(page).getByRole("button", { name: "Go to location" })).toHaveCount(0);
  await getSearch(page).getByRole("button", { name: "Go to", exact: true }).click();
  await expectShown(page, "attic", 2);
});

test("search: it can be closed, and keeps the text", async ({ page }) => {
  await searchFor(page, "hall");
  const search = getSearch(page);
  const ways = [
    () => page.keyboard.press("Escape"),
    () => getSearchButton(page).click(),
    () => page.getByTestId("map-layer").click(),
  ];
  for (const close of ways) {
    await close();
    await expect(search).toHaveCount(0);
    await getSearchButton(page).click();
    await expect(search.getByRole("searchbox")).toHaveValue("hall");
    await expect(search.getByRole("button", { name: "hall", exact: true })).toBeVisible();
  }
});

test("search: the wheel scrolls the results, which stay in a small window", async ({ builder, page }) => {
  await builder.chooseStory(storyPath("test.zip"));
  await expect(getBox(page, "toolshed")).toBeVisible();
  await page.setViewportSize({ width: 800, height: 420 });
  await searchFor(page, "a");
  await expect(getSearch(page)).toBeInViewport({ ratio: 0.99 });
  const results = getSearch(page).locator(".results");
  const { width } = await getBox(page, "toolshed").boundingBox();
  await results.hover();
  await page.mouse.wheel(0, 150);
  await expect.poll(() => results.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect((await getBox(page, "toolshed").boundingBox()).width).toBeCloseTo(width, 0);
});

test("search: Escape returns from the chosen item to the results, and then closes", async ({ page }) => {
  await searchFor(page, "hall");
  const search = getSearch(page);
  const input = search.getByRole("searchbox");
  const back = search.getByRole("button", { name: "Back to the results" });
  await search.getByRole("button", { name: "hall", exact: true }).click();
  expect((await back.boundingBox()).x).toBeGreaterThan((await input.boundingBox()).x);
  await page.keyboard.press("Escape");
  await expect(back).toHaveCount(0);
  await expect(input).toHaveValue("hall");
  await expect(input).toBeFocused();
  await expect(search.locator(".results")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);
});
