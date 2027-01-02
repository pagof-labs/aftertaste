import fs from "node:fs";
import { test, expect, storyPath, GamePage } from "./fixtures.js";
import packageJson from "../../package.json" with { type: "json" };

const TITLE = "Never let a water imp drive you home";
const WRONG_FILE = { name: "wrong.zip", mimeType: "application/zip", buffer: Buffer.from("not a zip") };

test("the version is always visible at the bottom left", async ({ builder, page }) => {
  const version = page.locator("#builder-version");
  await builder.open();
  await expect(version).toHaveText(`v${packageJson.version}`);
  await expect(version.getByRole("link", { name: "Aftertaste on GitHub" })).toHaveAttribute(
    "href",
    `${packageJson.homepage}/tree/${packageJson.version}`,
  );
  await expect(version).toBeInViewport({ ratio: 1 });
  await builder.start("test.zip");
  await builder.openFolders();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(version).toBeInViewport({ ratio: 1 });
});

test("the about panel has the changelog, collapsed", async ({ builder, page }) => {
  await builder.open();
  // the menu "Builder"
  await page.locator("bwc-builder-navbar .dropdown-toggle").first().click();
  await page.getByRole("button", { name: "About", exact: true }).click();
  const panel = page.locator("#aboutModalCanvas");
  const newest = panel.locator("details").first();
  const oldest = panel.locator("details").last();
  await expect(panel).toBeVisible();
  await expect(newest).toBeHidden();

  await panel.getByRole("button", { name: "Changelog" }).click();
  await expect(newest.getByRole("listitem").first()).toBeVisible();
  // the end of the transition: a click on what is still moving can be lost
  await expect(panel.locator("#about-changelog")).toHaveClass(/\bshow\b/);
  await expect(oldest.getByRole("listitem")).toBeHidden();
  await oldest.locator("summary").click();
  await expect(oldest).toContainText("1.2.0");
  await expect(oldest.getByRole("listitem")).toHaveText(/^\s*First version for the browser/);
});

test("the about panel has the license, collapsed", async ({ builder, page }) => {
  await builder.open();
  await page.locator("bwc-builder-navbar .dropdown-toggle").first().click();
  await page.getByRole("button", { name: "About", exact: true }).click();
  const panel = page.locator("#aboutModalCanvas");
  await expect(panel).toContainText("does not cover the stories");
  const text = panel.locator("#about-license");
  await expect(text).toBeHidden();

  await panel.getByRole("button", { name: "License" }).click();
  await expect(text).toBeVisible();
  await expect(text).toContainText("GNU GENERAL PUBLIC LICENSE");
  await expect(text).toContainText("END OF TERMS AND CONDITIONS");
});

test.describe("story files", () => {
  test("a story is shown with its entities", async ({ builder }) => {
    await builder.start("test.zip");
    await expect(builder.title).toHaveValue(TITLE);
    await expect(builder.page.locator("#mainCharacter")).toHaveValue("lazlo");
    await expect(builder.saveZipButton).toBeHidden();

    await builder.openFolders();
    await expect(builder.entity("garden")).toBeVisible();
    await expect(builder.entity("toolshed door")).toBeVisible();
    await expect(builder.entity("nix")).toBeVisible();
    await expect(builder.entity("the awakening", "text-group")).toBeVisible();
    // hidden by the default preferences
    await expect(builder.entity("nix inventory")).toBeHidden();
  });

  test("a new story can be created", async ({ builder }) => {
    await builder.open();
    await builder.menu("Story", "New story");
    await expect(builder.editStoryButton).toBeVisible();
    await builder.openFolders();
    await builder.add("text group");
    await expect(builder.modal.getByLabel("Unique name")).toHaveValue("");
  });

  test("the name of the file is next to the title of the story", async ({ builder, page }) => {
    const header = page.locator("#bwc-editor-header h1");
    await builder.start("test.zip");
    await expect(header).toHaveText(`${TITLE} (test.zip)`);

    // a new story has no file until it is saved
    await builder.menu("Story", "New story");
    await expect(header).not.toContainText(TITLE);
    await expect(header).not.toContainText(".zip");
    const downloading = page.waitForEvent("download");
    await builder.menu("Story", "Save as...");
    const fileName = (await downloading).suggestedFilename();
    await expect(header).toContainText(`(${fileName})`);
  });

  test("the button next to the title saves the changes, and disappears", async ({ builder }) => {
    await builder.start("test.zip");
    await builder.setTitle("A new title");
    const warning = builder.page.locator("#bwc-editor-header").getByText("You have unsaved changes");
    await expect(warning).toBeVisible();

    // "Edit" follows the name of the file, and "Save to file" is at the end of the line, also if the title is too long
    const box = (locator) => locator.boundingBox();
    const checkPositions = async () => {
      const [title, edit, save] = await Promise.all(
        [builder.page.locator("#bwc-editor-header h1"), builder.editStoryButton, builder.saveZipButton].map(box)
      );
      expect(edit.x - (title.x + title.width)).toBeCloseTo(16, 0);
      expect(builder.page.viewportSize().width - (save.x + save.width)).toBeCloseTo(24, 0);
      expect(save.y).toBeCloseTo(edit.y, 0);
    };
    await checkPositions();
    await builder.setTitle("A very long title ".repeat(20).trim());
    await checkPositions();

    const downloading = builder.page.waitForEvent("download");
    await builder.saveZipButton.click();
    expect((await downloading).suggestedFilename()).toBe("test.zip");
    await expect(builder.saveZipButton).toBeHidden();
    await expect(warning).toBeHidden();
  });

  test("the toolbar next to the title downloads the web bundle, plays and debugs the story", async ({ builder, page }) => {
    await builder.start("test.zip");
    const toolbar = page.getByRole("toolbar", { name: "Story", exact: true });
    await expect(toolbar.getByRole("button")).toHaveText(["Edit", "Download web bundle", "Play", "Debug"]);
    await builder.setTitle("A new title");
    await expect(builder.saveZipButton).toBeVisible();

    const downloading = page.waitForEvent("download");
    await toolbar.getByRole("button", { name: "Download web bundle", exact: true }).click();
    expect((await downloading).suggestedFilename()).toBe("test-bundle.zip");

    const opening = page.waitForEvent("popup");
    await toolbar.getByRole("button", { name: "Play", exact: true }).click();
    const game = await opening;
    await expect(game).toHaveURL(/index\.html/);
    await game.close();

    await toolbar.getByRole("button", { name: "Debug", exact: true }).click();
    await expect(page.locator("#debugModalCanvas")).toBeVisible();
  });

  test("a message tells that the story was loaded or saved, and disappears", async ({ builder }) => {
    await builder.start("test.zip");
    await expect(builder.lastToast).toHaveText("Story loaded from test.zip");
    await expect(builder.toast).toHaveText("", { timeout: 10_000 });
    await builder.menu("Story", "Save as...");
    await expect(builder.lastToast).toHaveText("Story downloaded as test.zip");
    await builder.toast.getByRole("button", { name: "Dismiss" }).click();
    // before it disappears by itself
    await expect(builder.toast).toHaveText("", { timeout: 2000 });
  });

  test("a story is saved again in its file, if it has one", async ({ builder, page }) => {
    const getSize = (name) =>
      page.evaluate(async (name) => {
        const handle = await (await navigator.storage.getDirectory()).getFileHandle(name);
        return (await handle.getFile()).size;
      }, name);
    await builder.open();
    // the pickers of the user, with files which are in the private storage of the page
    await page.evaluate(async (zip) => {
      const root = await navigator.storage.getDirectory();
      const loaded = await root.getFileHandle("loaded.zip", { create: true });
      const writable = await loaded.createWritable();
      await writable.write(Uint8Array.from(atob(zip), (char) => char.charCodeAt(0)));
      await writable.close();
      window.savePickers = 0;
      window.showOpenFilePicker = async () => [loaded];
      window.showSaveFilePicker = async () => {
        window.savePickers++;
        return root.getFileHandle("new.zip", { create: true });
      };
    }, fs.readFileSync(storyPath("test.zip"), "base64"));

    // a new story has no file until it is saved
    await builder.menu("Story", "New story");
    await builder.setTitle("New");
    await builder.saveZipButton.click();
    await expect(builder.saveZipButton).toBeHidden();
    await expect(builder.lastToast).toHaveText("Story saved in new.zip");
    await builder.setTitle("New again");
    await builder.saveZipButton.click();
    await expect(builder.saveZipButton).toBeHidden();
    expect(await page.evaluate(() => window.savePickers)).toBe(1);

    // a loaded one has it already. The other file does not change
    const newSize = await getSize("new.zip");
    await builder.menu("Story", "Load from .zip");
    await expect(builder.title).toHaveValue(TITLE);
    await builder.setTitle("Overwritten");
    await builder.menu("Story", "Save");
    await expect(builder.lastToast).toHaveText("Story saved in loaded.zip");
    await expect(builder.saveZipButton).toBeHidden();
    expect(await page.evaluate(() => window.savePickers)).toBe(1);
    expect(await getSize("new.zip")).toBe(newSize);

    await builder.menu("Story", "New story");
    await expect(builder.title).not.toHaveValue("Overwritten");
    await builder.menu("Story", "Save");
    await expect(builder.lastToast).toHaveText("Story saved in new.zip");
    expect(await page.evaluate(() => window.savePickers)).toBe(2);
    await builder.menu("Story", "Load from .zip");
    await expect(builder.title).toHaveValue("Overwritten");
  });

  test("a story with another extension leaves the open one", async ({ builder, dialogs }) => {
    await builder.start("test.zip");
    const alerted = builder.page.waitForEvent("dialog");
    dialogs.expect(/^Unable to load the story: "story\.txt" is not a \.zip file$/);
    await builder.chooseStory({ name: "story.txt", mimeType: "text/plain", buffer: Buffer.from("text") });
    await alerted;
    await expect(builder.title).toHaveValue(TITLE);
  });

  test("a file which is not a story leaves the open one", async ({ builder, dialogs }) => {
    await builder.start("test.zip");
    const alerted = builder.page.waitForEvent("dialog");
    dialogs.expect(/^Unable to load the story: /);
    await builder.chooseStory(WRONG_FILE);
    await alerted;
    await expect(builder.title).toHaveValue(TITLE);
    await builder.openFolders();
    await expect(builder.entity("garden")).toBeVisible();
  });

  test("unsaved changes are discarded only after a confirmation", async ({ builder, dialogs }) => {
    await builder.start("test.zip");
    await builder.setTitle("A new title");
    await expect(builder.saveZipButton).toBeVisible();

    const asked = builder.page.waitForEvent("dialog");
    dialogs.expect(/not saved in a \.zip file/, false);
    await builder.chooseStory(storyPath("test-map.zip"));
    await asked;
    await expect(builder.title).toHaveValue("A new title");

    dialogs.expect(/not saved in a \.zip file/, true);
    await builder.chooseStory(storyPath("test-map.zip"));
    await expect(builder.title).toHaveValue("Test map");
    await expect(builder.saveZipButton).toBeHidden();
  });

  test("the story is played in a new tab, with the unsaved changes", async ({ builder, context }) => {
    await builder.start("test.zip");
    await builder.setTitle("A new title");
    await expect(builder.saveZipButton).toBeVisible();

    const opening = context.waitForEvent("page");
    await builder.menu("Story", "Play");
    const game = new GamePage(await opening);
    await game.skipIntro();
    await expect(game.history).toContainText("A new title");
    // the story can be taken only once
    await expect(game.page).toHaveURL(/index\.html$/);
  });
});

test.describe("the logo of the navbar", () => {
  const logo = (builder) => builder.page.getByTitle("Go to the game", { exact: true });

  test("goes to the game after a confirmation", async ({ builder, dialogs }) => {
    await builder.open();
    dialogs.expect(/go to the game\?/, false);
    await logo(builder).click();
    await expect(builder.page).toHaveURL(/builder\.html$/);

    dialogs.expect(/go to the game\?/, true);
    await logo(builder).click();
    await expect(builder.page).toHaveURL(/\/index\.html$/);
  });

  test("warns about the unsaved changes, only once", async ({ builder, dialogs }) => {
    await builder.start("test.zip");
    await builder.setTitle("A new title");
    await expect(builder.saveZipButton).toBeVisible();

    dialogs.expect(/not saved in a \.zip file/, false);
    await logo(builder).click();
    await expect(builder.title).toHaveValue("A new title");

    dialogs.expect(/not saved in a \.zip file/, true);
    await logo(builder).click();
    await expect(builder.page).toHaveURL(/\/index\.html$/);
  });
});

test("the menu of the story has only what can be done without a story, until there is one", async ({ page, builder }) => {
  const navbar = page.locator("#builderNavbar");
  const item = (name) => navbar.getByRole("button", { name, exact: true });
  const needStory = ["Save", "Save as...", "Play", "Debug"];
  await page.goto("/builder.html");
  await item("Story").click();
  for (const name of ["New story", "Load from .zip"]) await expect(item(name)).toBeEnabled();
  for (const name of needStory) await expect(item(name)).toBeDisabled();

  await builder.start("test-consequences.zip");
  await item("Story").click();
  for (const name of needStory) await expect(item(name)).toBeEnabled();
});

test("the navbar is as high as the title of the story", async ({ page, builder }) => {
  await builder.start("test-map.zip");
  const [navbar, header] = await Promise.all(
    ["#builderNavbar", "#bwc-editor-header"].map((selector) => page.locator(selector).boundingBox())
  );
  expect(navbar.height).toBe(48);
  expect(header.height).toBe(48);
  expect(header.y).toBe(navbar.height);
});

test("the navbar, the title and the tabs stay in their place when the page scrolls", async ({ page, builder }) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  await builder.start("test.zip");
  await builder.openFolders();
  const title = page.getByRole("heading", { level: 1 });
  const fixed = [page.locator("#builderNavbar"), title, page.locator("#bwc-editor-tablist")];
  const getBoxes = () => Promise.all(fixed.map((locator) => locator.boundingBox()));
  const before = await getBoxes();
  expect(before[0].y).toBe(0);
  await page.mouse.move(640, 300);
  await page.mouse.wheel(0, 5000);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  expect(await getBoxes()).toEqual(before);

  // what is there can be used: the editor does not cover it
  await builder.setTitle("Another title");
  await expect(title).toHaveText("Another title (test.zip)");
  await builder.openMap();
  await expect(page.locator(".location-map")).toBeVisible();
  await builder.menu("Builder", "About");
  await expect(page.locator("#aboutModalCanvas")).toBeVisible();
});

test("the key bindings are listed, also without a story", async ({ builder, page }) => {
  await builder.open();
  await builder.menu("Builder", "Key bindings");
  const panel = page.locator("#keyBindingsModalCanvas");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("row", { name: "Shift + Drag" })).toContainText("Select many locations");
  await expect(panel.getByRole("row", { name: /^(Alt|Option) \+ Enter/ })).toContainText("Run the command under the cursor");
});

test("the color reference shows the colors which are used, also without a story", async ({ builder, page }) => {
  await builder.open();
  await builder.menu("Builder", "Color reference");
  const panel = page.locator("#colorReferenceModalCanvas");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("button", { name: "Protected word" })).toHaveCSS("color", "rgb(255, 214, 10)");
  const statuses = panel.getByRole("region", { name: "Statuses on the map" }).getByRole("listitem");
  await expect(statuses).toHaveCount(11);
  await expect(statuses.filter({ hasText: "initial" }).locator(".swatch")).toHaveCSS("background-color", "rgb(57, 136, 239)");
  const danger = panel.getByRole("listitem").filter({ hasText: "Deletions" });
  await expect(danger.locator(".swatch")).toHaveCSS("background-color", "rgb(220, 53, 69)");
});

test("the entities have the icon of their type", async ({ builder }) => {
  const icon = (scope, name) => scope.locator(`i.bi-${name}`);
  await builder.showProtectedWords();
  await builder.start("test-consequences.zip");
  await builder.openFolders();
  await expect(icon(builder.entity("hero"), "person-arms-up")).toBeVisible();
  await expect(icon(builder.entity("start"), "door-open")).toBeVisible();
  await expect(icon(builder.entity("lamp", "word"), "chat-dots")).toBeVisible();
  await builder.edit("lamp");
  await expect(icon(builder.modal.locator(".offcanvas-header"), "box")).toBeVisible();
  await builder.close();
  await builder.add("text group");
  await expect(icon(builder.modal.locator(".offcanvas-header"), "card-text")).toBeVisible();
  await builder.close();

  await builder.folder("story").getByRole("button", { name: "Folder menu" }).click();
  const item = builder.folder("story").getByRole("button", { name: "Add location", exact: true });
  await expect(icon(item, "door-open")).toBeVisible();
});

test("the names of locations, things and characters are shown as they are", async ({ builder }) => {
  const title = builder.modal.locator("h5.offcanvas-title");
  await builder.start("test.zip");
  await builder.openFolders();
  await expect(builder.entity("big hammer")).toHaveText("big hammer");
  await builder.edit("big hammer");
  await expect(title).toHaveText("big hammer");
  // the name itself does not change
  await expect(builder.modal.getByLabel("Unique name", { exact: true })).toHaveValue("big hammer");
});

test("the header of the modal has only the buttons of the open form", async ({ builder }) => {
  await builder.start("test.zip");
  await builder.openFolders();
  const save = builder.modal.locator(".offcanvas-header").getByRole("button", { name: "Save", exact: true });
  for (const [name, type] of [
    ["garden"],
    ["toolshed door"],
    ["nix"],
    ["wrench", "word"],
    ["the awakening", "text-group"],
    ["garden"],
  ]) {
    await builder.edit(name, type);
    await expect(save).toHaveCount(1);
    await expect(save).toBeDisabled();
    await builder.close();
  }
});

test("the panels do not cover the navbar and the title of the story", async ({ builder }) => {
  const bottom = async (selector) => {
    const { y, height } = await builder.page.locator(selector).boundingBox();
    return y + height;
  };
  const expectTop = async (panel, top) => {
    await builder.waitForModal(panel);
    const { y, height } = await panel.boundingBox();
    expect(y).toBe(top);
    expect(y + height).toBe(builder.page.viewportSize().height);
  };
  await builder.open();
  const about = builder.page.locator("#aboutModalCanvas");
  await builder.menu("Builder", "About");
  await expectTop(about, await bottom("#builderNavbar")); // there is no title yet
  await about.getByRole("button", { name: "Close", exact: true }).click();
  await expect(about).toBeHidden();

  await builder.chooseStory(storyPath("test.zip"));
  await expect(builder.title).not.toHaveValue("");
  await builder.openStoryForm();
  await expectTop(builder.storyForm, await bottom("#bwc-editor-header"));
  await builder.closeStoryForm();
});
