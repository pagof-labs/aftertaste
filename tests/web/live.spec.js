// The live mode: the builder shows the state of the game which it opened
import fs from "node:fs";
import JSZip from "jszip";
import { test, expect, GamePage } from "./fixtures.js";

const sign = (page) => page.getByRole("status", { name: "Live mode" });
/** One of the icons, which are the same on both pages */
const control = (page, name) => page.locator(".debug-controls").getByRole("button", { name, exact: true });

const question = (page) => page.getByRole("dialog", { name: "Save the script?" });
/** The commands of the game are in the script, which was not saved */
const discard = (page) => question(page).getByRole("button", { name: "Don't save" }).click();

async function debug(builder, context, file = "test.zip") {
  await builder.start(file);
  await builder.menu("Story", "Debug");
  const opening = context.waitForEvent("page");
  await builder.page.getByRole("button", { name: "Start debugging" }).click();
  const game = new GamePage(await opening);
  await expect(sign(builder.page)).toBeVisible();
  // the intro does not wait for ENTER
  await game.waitForPrompt();
  return game;
}

test("the open forms follow the game, and nothing can be changed", async ({ builder, context }) => {
  const game = await debug(builder, context);
  const { page, modal } = builder;
  await expect(sign(game.page)).toBeVisible();
  await expect(builder.title).toBeDisabled();

  // the folders can be used
  await builder.openFolders();
  await expect(page.getByRole("button", { name: "Folder menu" })).toHaveCount(0);
  await builder.edit("toolshed");
  const status = modal.getByLabel("Location status");
  await expect(status.locator("option:checked")).toHaveText("initial");
  await expect(status).toBeDisabled();
  await expect(modal.getByRole("button", { name: /^(Save|Delete|Add status)/ })).toHaveCount(0);

  await game.command("take cans of paint"); // with a transition
  await game.command("open door");
  await expect(status.locator("option:checked")).toHaveText("door.opened");
  const section = await builder.openStatus("initial");
  await expect(section.getByLabel("Label", { exact: true })).toBeDisabled();

  // the buttons of the directions only navigate
  const directions = await builder.openStatus("door.opened", "Directions");
  await expect(directions.locator("#directionLocation_N")).toBeDisabled();
  await expect(directions.locator(".direction-button:enabled")).not.toHaveCount(0);

  await modal.getByRole("group", { name: "Things in this location" }).getByRole("button", { name: "toolshed door" }).click();
  await expect(modal.getByLabel("Thing status").locator("option:checked")).toHaveText("open");
  await builder.close();
  await builder.edit("paints");
  await expect(modal.getByLabel("Thing location").locator("option:checked")).toHaveText("lazlo inventory");

  // the form shows the written story again
  await builder.close();
  await control(page, "Exit").click();
  await discard(page);
  await expect(sign(page)).toBeHidden();
  await expect(sign(game.page)).toBeHidden();
  await builder.edit("paints");
  await expect(modal.getByLabel("Thing location").locator("option:checked")).toHaveText("toolshed");
  await expect(modal.getByLabel("Thing location")).toBeEnabled();
  await builder.close();
  await game.command("look");
});

test("the builder notes are only a text, shown if there are some", async ({ builder, context }) => {
  const { modal } = builder;
  const NOTES = "To do:\n- a <b>better</b> description";
  const field = modal.getByRole("textbox", { name: "Builder notes" });
  const text = modal.getByRole("group", { name: "Builder notes" });
  await builder.start("test.zip");
  await builder.openFolders();
  await builder.edit("garden");
  await expect(text).toHaveCount(0);
  await field.fill(NOTES);
  await builder.save();

  await builder.menu("Story", "Debug");
  const opening = context.waitForEvent("page");
  await builder.page.getByRole("button", { name: "Start debugging" }).click();
  const game = new GamePage(await opening);
  await game.waitForPrompt();
  await builder.openFolders();
  await builder.edit("garden");
  await expect(text).toContainText(NOTES, { useInnerText: true });
  await expect(field).toHaveCount(0);
  await builder.close();
  await builder.edit("toolshed");
  await expect(modal.getByLabel("Location status")).toBeDisabled();
  await expect(text).toHaveCount(0);
  await expect(field).toHaveCount(0);

  // the open form has the field again when the game ends
  await game.page.close();
  await expect(field).toBeEnabled();
  await expect(text).toHaveCount(0);
});

test("a form which is open when the game ends goes back to the written story", async ({ builder, context }) => {
  const game = await debug(builder, context);
  await game.command("open door");
  await builder.openFolders();
  await builder.edit("toolshed");
  const status = builder.modal.getByLabel("Location status");
  await expect(status.locator("option:checked")).toHaveText("door.opened");
  await game.page.close();
  // also if a form is open, which is still there
  await expect(question(builder.page).getByRole("button", { name: "Cancel" })).toHaveCount(0);
  await discard(builder.page);
  await expect(question(builder.page)).toHaveCount(0);
  await expect(status.locator("option:checked")).toHaveText("initial");
  await expect(status).toBeEnabled();
  await expect(builder.modal.getByText("You have unsaved changes")).toHaveClass(/invisible/);
  await builder.close();
  const notice = builder.page.getByText("The game is not connected any more");
  await expect(notice).toBeVisible();
  await builder.page.getByRole("button", { name: "Close the notice" }).click();
  await expect(notice).toBeHidden();
  await builder.expectNoChanges();
});

test("the game can end the live mode, and goes on", async ({ builder, context }) => {
  const game = await debug(builder, context);
  await control(game.page, "Exit").click();
  await expect(sign(game.page)).toBeHidden();
  await expect(sign(builder.page)).toBeHidden();
  await expect(builder.title).toBeEnabled();
  await game.command("look");
});

test("the live mode ends when the player quits, or the builder is closed", async ({ builder, context, dialogs }) => {
  const game = await debug(builder, context);
  dialogs.expect(/quit/i, true);
  await game.type("quit");
  await expect(sign(builder.page)).toBeHidden();
  await expect(builder.title).toBeEnabled();

  await builder.menu("Story", "Debug");
  await builder.page.getByRole("button", { name: "Start debugging" }).click();
  await expect(sign(game.page)).toBeVisible();
  await builder.page.close();
  await expect(sign(game.page)).toBeHidden();
});

test("the tab of the game is used again by Play and Debug", async ({ builder, context }) => {
  const game = await debug(builder, context);
  const { page } = builder;
  // also during a session, which ends
  await builder.menu("Story", "Play");
  await expect(sign(page)).toBeHidden();
  await expect(sign(game.page)).toBeHidden();
  await game.skipIntro();
  await game.command("look");

  await builder.menu("Story", "Debug");
  await page.getByRole("button", { name: "Start debugging" }).click();
  await expect(sign(page)).toBeVisible();
  await expect(sign(game.page)).toBeVisible();
  expect(context.pages()).toHaveLength(2);

  // a builder in the tab of the game is not replaced by its own game
  await game.page.goto("/builder.html");
  expect(await game.page.evaluate(() => window.name)).toBe("");
});

test("a zip saved during the live mode has the written story", async ({ builder, context }, testInfo) => {
  const game = await debug(builder, context);
  await game.command("open door");
  await builder.openFolders();
  const file = await builder.saveZip(testInfo);
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const { db } = JSON.parse(await zip.file(/story\.json$/)[0].async("string"));
  expect(db.tables.Location.by.id[1].StatusId).toBe(1);
});

test("the map shows where the characters are and the current statuses, and keeps the numbers of the layers", async ({ builder, context }) => {
  const game = await debug(builder, context, "test-map.zip");
  const { page } = builder;
  // the debugging starts from there
  await expect(page.getByRole("tab", { name: "story map" })).toHaveAttribute("aria-selected", "true");
  const node = (name) => page.locator(".svelte-flow__node").filter({ has: page.getByRole("button", { name, exact: true }) });
  const hero = (scope) => scope.locator(".character").getByRole("button", { name: "hero" });
  await expect(hero(node("hall"))).toBeVisible();
  await expect(node("hall").locator(".status.current")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Location menu" })).toHaveCount(0);

  await game.command("up");
  await expect(hero(node("landing"))).toBeAttached();
  await expect(hero(page)).toHaveCount(1);
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 1");
  await page.getByRole("button", { name: "Layer below" }).click();
  await expect(page.getByTestId("map-layer")).toHaveText("Layer 0");

  // an exit can be seen, but not changed
  await node("hall").getByRole("button", { name: "See exit up" }).click();
  const form = page.getByRole("dialog", { name: "hall up" });
  await expect(form.locator("select").last()).toBeDisabled();
  await expect(form.getByRole("button", { name: /Save|Remove/ })).toHaveCount(0);

  await control(page, "Exit").click();
  await discard(page);
  await expect(hero(node("hall"))).toBeVisible();
  await expect(hero(page)).toHaveCount(1);
});

test("the map follows the main character", async ({ builder, context }) => {
  const game = await debug(builder, context, "test-map.zip");
  const { page } = builder;
  const node = (name) => page.locator(".svelte-flow__node").filter({ has: page.getByRole("button", { name, exact: true }) });
  const layer = page.getByTestId("map-layer");
  const expectCentered = (name) =>
    expect
      .poll(async () => {
        const box = await node(name).boundingBox();
        const map = await page.locator(".location-map").boundingBox();
        const getDistance = (start, side) => Math.abs(box[start] + box[side] / 2 - map[start] - map[side] / 2);
        return Math.max(getDistance("x", "width"), getDistance("y", "height"));
      })
      .toBeLessThan(3);

  // the flash waits for the page to be visible, as it is when the user goes back to it
  await page.bringToFront();
  await expectCentered("hall");
  await expect(page.locator(".flash")).toHaveCount(0);

  await game.command("up");
  await page.bringToFront();
  await expect(node("landing").locator(".flash")).toBeAttached();
  await expect(layer).toHaveText("Layer 1");
  await expectCentered("landing");
  await expect(page.locator(".flash")).toHaveCount(0);

  // a command which does not move the character does not move the map
  await page.getByRole("button", { name: "Layer below" }).click();
  await game.command("look");
  await expect(layer).toHaveText("Layer 0");

  // the button goes where the character is in the game, not in the written story
  await page.getByRole("button", { name: "Center on Main Character" }).click();
  await expect(node("landing").locator(".flash")).toBeAttached();
  await expect(layer).toHaveText("Layer 1");
  await expectCentered("landing");
  await expect(page.locator(".flash")).toHaveCount(0);

  // with the map hidden, it goes there when it is opened
  await page.getByRole("tab", { name: "story entity folders" }).click();
  await game.command("down");
  await game.command("up");
  await page.bringToFront();
  await page.getByRole("tab", { name: "story map" }).click();
  await expect(node("landing").locator(".flash")).toBeAttached();
  await expect(layer).toHaveText("Layer 1");
  await expectCentered("landing");

  // the written story is not followed
  await control(page, "Exit").click();
  await discard(page);
  await expect(node("hall").locator(".character")).toHaveCount(1);
  await expect(layer).toHaveText("Layer 1");
});

test("the builder and the game have a button which opens the other tab", async ({ builder, context }) => {
  const game = await debug(builder, context);
  const openBuilder = game.page.getByRole("button", { name: "Open builder" });
  const debuggerBar = builder.page.getByRole("region", { name: "Debugger" });
  const openGame = debuggerBar.getByRole("button", { name: "Open game" });
  const tabs = context.pages().length;
  // the test cannot see which tab is shown, but only that the right one is found, and not a new one
  for (const page of [builder.page, game.page]) {
    await page.evaluate(() => {
      const { open } = window;
      window.open = (...args) => (window.shownTab = open.apply(window, args));
    });
  }
  await openBuilder.click();
  expect(await game.page.evaluate(() => window.shownTab === window.opener)).toBe(true);
  await openGame.click();
  expect(await builder.page.evaluate(() => window.shownTab.location.pathname)).toMatch(/index\.html$/);
  expect(context.pages()).toHaveLength(tabs);
  // nothing was loaded again
  await expect(sign(builder.page)).toBeVisible();
  await game.command("look");

  await control(game.page, "Exit").click();
  await expect(openBuilder).toBeHidden();
  await expect(openGame).toHaveCount(0);
});
