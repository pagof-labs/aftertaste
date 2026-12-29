// Undo and redo with the keys. What each change does is in tests/history.test.cjs
import { test, expect } from "./fixtures.js";

const UNDO = "ControlOrMeta+z";
const REDO = "ControlOrMeta+Shift+z";

const getBox = (page, name) =>
  page.locator(".svelte-flow__node").filter({ has: page.locator(`.location-name button:text-is("${name}")`) });
const getTransform = (page, name) => getBox(page, name).evaluate((element) => element.style.transform);

test.beforeEach(async ({ builder, page }) => {
  await builder.start("test-map.zip");
  await builder.openMap();
  await expect(getBox(page, "hall")).toBeVisible();
});

async function dragIsland(page) {
  const { x, y } = await getBox(page, "island").boundingBox();
  await page.mouse.move(x + 60, y + 30);
  await page.mouse.down();
  await page.mouse.move(x + 113, y - 27, { steps: 5 });
  await page.mouse.up();
}

test("a location which was dragged goes back, and there again", async ({ builder, page }) => {
  // there is nothing to undo, and no message
  await page.keyboard.press(UNDO);
  await page.waitForTimeout(200); // the time of an undo
  await expect(builder.toast).not.toContainText(/undo/i);
  await builder.expectNoChanges();

  const before = await getTransform(page, "island");
  await dragIsland(page);
  await expect(builder.saveZipButton).toBeVisible();
  const after = await getTransform(page, "island");
  expect(after).not.toBe(before);

  await page.keyboard.press(UNDO);
  await expect(builder.lastToast).toHaveText("Undone: position of location island");
  await expect.poll(() => getTransform(page, "island")).toBe(before);
  await page.keyboard.press(REDO);
  await expect(builder.lastToast).toHaveText("Redone: position of location island");
  await expect.poll(() => getTransform(page, "island")).toBe(after);
  const messages = await builder.toast.locator(".toast").count();
  await page.keyboard.press(REDO);
  await page.waitForTimeout(200);
  expect(await builder.toast.locator(".toast").count()).toBeLessThanOrEqual(messages);
  expect(await getTransform(page, "island")).toBe(after);
});

test("the messages are in a column, and move up when one leaves", async ({ builder, page }) => {
  const toasts = builder.toast.locator(".toast");
  const undone = "Undone: position of location island";
  const redone = "Redone: position of location island";
  await dragIsland(page);
  await expect(builder.saveZipButton).toBeVisible();
  await expect(toasts).toHaveCount(0, { timeout: 10_000 }); // the one of the loaded story
  await page.keyboard.press(UNDO);
  await expect(toasts).toHaveText([undone]);
  await page.keyboard.press(REDO);
  await expect(toasts).toHaveText([undone, redone]);
  const first = await toasts.first().boundingBox();
  const second = await toasts.last().boundingBox();
  expect(second.x).toBe(first.x);
  expect(second.y).toBeGreaterThan(first.y + first.height);

  await toasts.first().getByRole("button", { name: "Dismiss" }).click();
  await expect(toasts).toHaveText([redone], { timeout: 2000 });
  await expect.poll(async () => (await toasts.boundingBox()).y).toBe(first.y);
  // the other one also leaves by itself
  await expect(toasts).toHaveCount(0, { timeout: 10_000 });

  // many messages do not fill the page
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press(UNDO);
    await page.keyboard.press(REDO);
  }
  await expect(toasts.last()).toHaveText(redone);
  await expect(toasts).toHaveCount(5);
});

test("a deleted location comes back with its exits, and its form can be opened", async ({ builder, page, dialogs }) => {
  const exits = page.locator('[aria-label^="hall east to kitchen"]').first();
  await expect(exits).toBeAttached();
  await getBox(page, "kitchen").locator(".location-name button").click();
  await builder.waitForModal();
  dialogs.expect(/delete the location/, true);
  await page.locator("#editFormActions").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(builder.modal).toBeHidden();
  await expect(getBox(page, "kitchen")).toHaveCount(0);

  await page.keyboard.press(UNDO);
  await expect(builder.lastToast).toHaveText("Undone: location kitchen");
  await expect(getBox(page, "kitchen")).toBeVisible();
  await expect(exits).toBeAttached();
  await getBox(page, "kitchen").locator(".location-name button").click();
  await builder.waitForModal();
  await expect(builder.modal.locator("#editModalCanvasLabel").first()).toContainText("kitchen");
  await expect(builder.modal.locator("option", { hasText: "flooded" }).first()).toBeAttached();
});

test("the story does not change from a text field, or while a form is open", async ({ builder, page }) => {
  await dragIsland(page);
  await expect(builder.saveZipButton).toBeVisible();
  const after = await getTransform(page, "island");
  const expectSame = async () => {
    await page.keyboard.press(UNDO);
    await page.waitForTimeout(200); // the time of an undo
    expect(await getTransform(page, "island")).toBe(after);
    await expect(builder.toast).not.toContainText("Undone");
  };

  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("searchbox").first().pressSequentially("abc");
  await expectSame();
  await page.keyboard.press("Escape");

  await getBox(page, "hall").getByRole("button", { name: "Edit exit north", exact: true }).click();
  await expect(page.locator(".exit-form")).toBeVisible();
  await expectSame();
  await page.keyboard.press("Escape");

  await getBox(page, "hall").locator(".location-name button").click();
  await builder.waitForModal();
  await expectSame();
  await page.keyboard.press("Escape");
  await expect(builder.modal).toBeHidden();

  await page.keyboard.press(UNDO);
  await expect(builder.lastToast).toContainText("Undone");
});

test("nothing is undone while the builder shows a game", async ({ builder, page, dialogs }) => {
  await dragIsland(page);
  await expect(builder.saveZipButton).toBeVisible();
  const after = await getTransform(page, "island");
  await builder.menu("Story", "Debug");
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Start debugging" }).click();
  await opened;
  await expect(page.locator("#debugModalCanvas")).toBeHidden();
  await expect(getBox(page, "hall").getByRole("button", { name: "Location menu" })).toHaveCount(0);
  await page.bringToFront();
  await page.locator("body").evaluate(() => document.activeElement.blur());
  dialogs.expect(/cannot be changed while the builder shows a game/, true);
  await page.keyboard.press(UNDO);
  await expect(builder.toast).not.toContainText("Undone");
  expect(await getTransform(page, "island")).toBe(after);
});
