// The title of the story above the map, and the panel with its details
import { test, expect } from "./fixtures.js";

const field = (builder, label) => builder.storyForm.getByLabel(label, { exact: true });
const button = (builder, name) => builder.storyForm.getByRole("button", { name, exact: true });
const intro = (builder) => builder.page.locator("#intro");
const mainCharacter = (builder) => builder.page.locator("#mainCharacter");

test("the details of the story are in the saved zip", async ({ builder }, testInfo) => {
  await builder.start("test.zip");
  await builder.openStoryForm();
  const values = {
    Subtitle: "A new subtitle",
    Author: "Somebody else",
    Version: "9.8.7",
    "Artifact id": "renamed",
    "Save file version": "42",
  };
  for (const [label, value] of Object.entries(values)) {
    await field(builder, label).fill(value);
  }
  await builder.saveStoryForm();
  await expect(builder.saveZipButton).toBeVisible();
  await builder.reload(testInfo);
  for (const [label, value] of Object.entries(values)) await expect(field(builder, label)).toHaveValue(value);
});

test("the intro and the main character are in the saved zip", async ({ builder }, testInfo) => {
  await builder.start("test.zip");
  await expect(intro(builder).locator("option:checked")).toHaveText("the awakening");
  await expect(mainCharacter(builder)).toHaveValue("lazlo");
  await builder.openStoryForm();
  await intro(builder).selectOption({ label: "you drank the night away" });
  await mainCharacter(builder).selectOption("nix");
  await builder.saveStoryForm();
  await builder.reload(testInfo);
  await expect(intro(builder).locator("option:checked")).toHaveText("you drank the night away");
  await expect(mainCharacter(builder)).toHaveValue("nix");
});

test("the intro and the main character can be edited from the panel of the story", async ({ builder }) => {
  await builder.start("test.zip");
  const heading = builder.modal.locator("h5.offcanvas-title");
  for (const [button, name] of [
    ["Edit intro", "the awakening"],
    ["Edit main character", "lazlo"],
  ]) {
    await builder.openStoryForm();
    await builder.storyForm.getByRole("button", { name: button, exact: true }).click();
    await builder.waitForModal();
    await expect(builder.storyForm).toBeHidden();
    await expect(heading).toHaveText(name);
    await builder.close();
  }
  await builder.expectNoChanges();
});

test("another language adds its reserved words", async ({ builder, context }, testInfo) => {
  await context.addInitScript(() =>
    localStorage.setItem("aftertaste-preferences", JSON.stringify({ "builder.show-reserved-words": true }))
  );
  await builder.start("test.zip");
  await builder.openFolders();
  await expect(builder.entity("restart", "word")).toBeVisible();
  await expect(builder.entity("北", "word")).toHaveCount(0);
  await builder.openStoryForm();
  await field(builder, "Language").selectOption({ label: "Japanese" });
  await builder.saveStoryForm();
  await builder.openFolders();
  await expect(builder.entity("北", "word")).toBeVisible();

  await builder.reload(testInfo);
  await expect(field(builder, "Language")).toHaveValue("japanese");
  await builder.openFolders();
  await expect(builder.entity("北", "word")).toBeVisible();
});

test("a field which does not change is not an unsaved change", async ({ builder }) => {
  await builder.start("test.zip");
  await builder.openStoryForm();
  for (const label of ["Title", "Subtitle", "Author", "Version", "Artifact id", "Save file version"]) {
    const value = await field(builder, label).inputValue();
    await field(builder, label).fill("9999");
    await expect(button(builder, "Save")).toBeEnabled();
    await field(builder, label).fill(value);
    await expect(button(builder, "Save")).toBeDisabled();
  }
  await builder.closeStoryForm();
  await builder.expectNoChanges();
});

test("the map is the first view, with the title of the story", async ({ builder, page }) => {
  await builder.start("test-map.zip");
  await expect(page.locator(".location-map")).toBeVisible();
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("Test map (test-map.zip)");
  await builder.setTitle("Another map");
  await expect(title).toHaveText("Another map (test-map.zip)");
  await builder.setTitle("");
  await expect(title).toHaveText("Untitled story (test-map.zip)");
});

test("the title and its button stay visible in all the tabs, also when the page scrolls", async ({ builder, page }) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  await builder.start("test.zip");
  await builder.openFolders();
  const title = page.getByRole("heading", { level: 1 });
  const { y } = await title.boundingBox();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  expect((await title.boundingBox()).y).toBeCloseTo(y, 0);
  await expect(page.getByRole("tab", { name: "story map" })).toBeInViewport({ ratio: 1 });
  await builder.setTitle("Another title");
  await expect(title).toHaveText("Another title (test.zip)");
  await expect(builder.folders).toBeVisible();
});

test("the panel is saved with its buttons, in one step", async ({ builder, page }, testInfo) => {
  await builder.start("test.zip");
  const author = await field(builder, "Author").inputValue();
  await builder.openStoryForm();
  const warning = builder.storyForm.getByText("You have unsaved changes");
  await expect(warning).toHaveClass(/invisible/);
  await expect(button(builder, "Delete")).toHaveCount(0);
  for (const name of ["Save", "Save and continue"]) await expect(button(builder, name)).toBeDisabled();

  await field(builder, "Author").fill("Somebody else");
  await field(builder, "Status line, left").fill("Hello ");
  await mainCharacter(builder).selectOption("nix");
  await expect(warning).not.toHaveClass(/invisible/);
  await builder.expectNoChanges();
  await page.screenshot({ path: testInfo.outputPath("panel.png") });

  await button(builder, "Save and continue").click();
  await expect(builder.saveZipButton).toBeVisible();
  await expect(button(builder, "Save and continue")).toBeDisabled();
  await expect(warning).toHaveClass(/invisible/);
  await expect(builder.storyForm).toHaveClass(/\bshow\b/);
  await builder.closeStoryForm();
  await expect(field(builder, "Author")).toHaveValue("Somebody else");

  await page.keyboard.press("ControlOrMeta+z");
  await expect(field(builder, "Author")).toHaveValue(author);
  await expect(field(builder, "Status line, left")).toHaveValue("");
  await expect(mainCharacter(builder)).toHaveValue("lazlo");
});

test("closing the panel with unsaved changes asks for a confirmation", async ({ builder, page, dialogs }) => {
  await builder.start("test.zip");
  const author = await field(builder, "Author").inputValue();
  const ways = {
    close: () => button(builder, "Close").click(),
    escape: () => page.keyboard.press("Escape"),
    intro: () => button(builder, "Edit intro").click(),
  };
  for (const [name, close] of Object.entries(ways)) {
    await builder.openStoryForm();
    await field(builder, "Author").fill("Somebody else");
    dialogs.expect(/You have unsaved changes/, false);
    await close();
    await expect(builder.storyForm).toHaveClass(/\bshow\b/);
    await expect(field(builder, "Author")).toHaveValue("Somebody else");

    dialogs.expect(/You have unsaved changes/);
    await close();
    await expect(builder.storyForm).toBeHidden();
    await expect(field(builder, "Author")).toHaveValue(author);
    if (name === "intro") await builder.waitForModal();
    else await expect(builder.modal).toBeHidden();
  }
  await builder.expectNoChanges();
});

test("the panel cannot be saved with a wrong version or without a main character", async ({ builder }) => {
  await builder.start("test.zip");
  await builder.openStoryForm();
  await field(builder, "Save file version").fill("two");
  await expect(builder.storyForm.getByText("A whole number is required")).toBeVisible();
  await expect(button(builder, "Save")).toBeDisabled();
  await field(builder, "Save file version").fill("77");
  await expect(button(builder, "Save")).toBeEnabled();
  await mainCharacter(builder).selectOption("");
  await expect(builder.storyForm.getByText("A main character is required")).toBeVisible();
  await expect(button(builder, "Save")).toBeDisabled();
  await mainCharacter(builder).selectOption("nix");
  await builder.saveStoryForm();
});

test("the map fills the window, up to its margins", async ({ builder, page }) => {
  await builder.start("test-map.zip");
  await builder.setTitle("A very long title ".repeat(20).trim()); // still on one line
  for (const height of [600, 900]) {
    await page.setViewportSize({ width: 1280, height });
    const measure = () =>
      page.evaluate(() => {
        const navbar = document.querySelector("#builderNavbar").getBoundingClientRect();
        const title = document.querySelector("h1").getBoundingClientRect();
        const row = document.querySelector("h1").parentElement.getBoundingClientRect();
        const tabs = document.querySelector("#bwc-editor-tablist").getBoundingClientRect();
        const map = document.querySelector(".location-map").getBoundingClientRect();
        const { scrollHeight, scrollWidth, clientWidth } = document.documentElement;
        return {
          top: row.top - navbar.bottom,
          above: map.top - title.bottom,
          below: innerHeight - map.bottom,
          scroll: scrollHeight - innerHeight,
          right: clientWidth - map.right,
          titleRight: clientWidth - row.right,
          left: tabs.left,
          middle: map.left - tabs.right,
          sideScroll: scrollWidth - clientWidth,
        };
      });
    await expect
      .poll(measure)
      .toEqual({ top: 8, above: 9, below: 8, scroll: 0, right: 8, titleRight: 8, left: 8, middle: 8, sideScroll: 0 });
  }

  await builder.openFolders();
  const measureFolders = () =>
    page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.documentElement;
      const folders = document.querySelector("#bwc-editor-folders").getBoundingClientRect();
      return { right: clientWidth - folders.right, sideScroll: scrollWidth - clientWidth };
    });
  await expect.poll(measureFolders).toEqual({ right: 8, sideScroll: 0 });
});
