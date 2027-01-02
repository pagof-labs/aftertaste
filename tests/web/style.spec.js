// The font and the colors of the game, chosen in the panel of the story
import fs from "node:fs";
import JSZip from "jszip";
import { test, expect, storyPath } from "./fixtures.js";

const field = (builder, label) => builder.storyForm.getByLabel(label, { exact: true });
/** A copy of test.zip, as a file which the user can choose. `images` are data URLs by name, which replace the SVG */
async function createStory(style, images = {}) {
  const zip = await JSZip.loadAsync(fs.readFileSync(storyPath("test.zip")));
  const [entry] = zip.file(/^[^/]+\/story\.json$/);
  zip.file(entry.name, JSON.stringify({ ...JSON.parse(await entry.async("string")), style }));
  for (const [name, dataUrl] of Object.entries(images)) {
    zip.remove(`test/images/${name}.svg`);
    zip.file(`test/images/${name}.png`, dataUrl.split(",")[1], { base64: true });
  }
  return { name: "styled.zip", mimeType: "application/zip", buffer: await zip.generateAsync({ type: "nodebuffer" }) };
}

async function playStory(game, style, images) {
  await game.open();
  await game.chooseStory(await createStory(style, images));
  await game.skipIntro();
}

/** The data URL of a PNG of one color */
const createPng = (page, ...args) =>
  page.evaluate(([width, height, color]) => {
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const context = canvas.getContext("2d");
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
    return canvas.toDataURL("image/png");
  }, args);

const preview = (scope) => scope.getByRole("group", { name: "Preview of the game" });

async function openStyle(builder) {
  await builder.openStoryForm();
  await builder.openSection("Style of the game", builder.storyForm);
}

test("the style is shown in the preview, and saved in the zip", async ({ builder }, testInfo) => {
  await builder.start("test.zip");
  await openStyle(builder);
  const answer = preview(builder.storyForm).getByText("You take the key.");
  await expect(answer).toHaveCSS("color", "rgb(0, 100, 0)");

  await field(builder, "Theme").selectOption("Paper");
  await expect(answer).toHaveCSS("color", "rgb(31, 107, 44)");
  await field(builder, "Font").selectOption("Georgia");
  await expect(answer).toHaveCSS("font-family", "Georgia, serif");
  await field(builder, "Success").fill("#123456");
  await field(builder, "Page").fill("#0a0b0c");
  await expect(answer).toHaveCSS("color", "rgb(18, 52, 86)");
  await expect(field(builder, "Use the color of the theme: Success")).toBeVisible();

  // the changed colors stay, and can be reset
  await field(builder, "Theme").selectOption("Amber");
  await expect(field(builder, "Success")).toHaveValue("#123456");
  await expect(field(builder, "Error")).toHaveValue("#ff8266");
  await field(builder, "Theme").selectOption("Paper");
  await field(builder, "Use the color of the theme: Page").click();
  await expect(field(builder, "Page")).toHaveValue("#d8cfbb");
  await builder.saveStoryForm();

  await builder.reload(testInfo);
  await openStyle(builder);
  await expect(field(builder, "Font")).toHaveValue("georgia");
  await expect(field(builder, "Theme")).toHaveValue("paper");
  await expect(field(builder, "Success")).toHaveValue("#123456");
  await expect(answer).toHaveCSS("color", "rgb(18, 52, 86)");
});

test("all the colors go back to those of the theme, and closing the panel discards the changes", async ({ builder, dialogs }) => {
  await builder.start("test.zip");
  await openStyle(builder);
  const reset = builder.storyForm.getByRole("button", { name: "Use all the colors of the theme", exact: true });
  await expect(reset).toBeDisabled();
  await field(builder, "Frame").fill("#ff0000");
  await field(builder, "Error").fill("#00ff00");
  await reset.click();
  await expect(field(builder, "Frame")).toHaveValue("#909090");
  await expect(builder.storyForm.getByRole("button", { name: "Save", exact: true })).toBeDisabled();

  await field(builder, "Theme").selectOption("Blue");
  dialogs.expect(/You have unsaved changes/);
  await builder.closeStoryForm();
  await openStyle(builder);
  await expect(field(builder, "Theme")).toHaveValue("aftertaste");
  await builder.expectNoChanges();
});

test("the preferences are for the new stories, and not for the open one", async ({ builder, page }) => {
  await builder.start("test.zip");
  const panel = page.locator("#preferencesModalCanvas");
  await builder.menu("Builder", "Preferences");
  await builder.waitForModal(panel);
  await panel.getByLabel("Font of the new stories", { exact: true }).selectOption("Times New Roman");
  await panel.getByLabel("Theme of the new stories", { exact: true }).selectOption("Green phosphor");
  await expect(preview(panel).getByText("You take the key.")).toHaveCSS("color", "rgb(92, 242, 133)");
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel).toBeHidden();

  await openStyle(builder);
  await expect(field(builder, "Theme")).toHaveValue("aftertaste");
  await builder.closeStoryForm();
  await builder.expectNoChanges();
  await builder.menu("Story", "New story");
  await expect(builder.title).toHaveValue("New Story");
  await openStyle(builder);
  await expect(field(builder, "Font")).toHaveValue("times");
  await expect(field(builder, "Theme")).toHaveValue("green");
});

test("a wrong preference is the same as a missing one", async ({ builder, page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("aftertaste-preferences", JSON.stringify({ "builder.game-font": "toString", "builder.game-theme": 3 })),
  );
  await builder.open();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("aftertaste-preferences")));
  expect(stored).toMatchObject({ "builder.game-font": "vt323", "builder.game-theme": "aftertaste" });
});

test("the game has the style of the story until its end", async ({ game, dialogs }) => {
  await playStory(game, { font: "georgia", theme: "paper", colors: { success: "#123456" } });
  const body = game.page.locator("body");
  await game.command("inventory");
  await expect(game.history.locator(".text-success").last()).toHaveCSS("color", "rgb(18, 52, 86)");
  await expect(game.history).toHaveCSS("font-family", "Georgia, serif");
  await expect(body).toHaveCSS("background-color", "rgb(216, 207, 187)");
  // the separators have a font with a fixed width, and stay in one line
  const separator = game.history.locator(".fixed-width").last();
  await expect(separator).toHaveCSS("font-family", /Courier/);
  expect((await separator.boundingBox()).height).toBeLessThan(30);

  dialogs.expect(/./);
  await game.type("quit");
  await expect(game.page.locator("#start")).toBeVisible();
  await expect(body).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(body).toHaveCSS("font-family", /VT323/);
});

// the other status of the location has an SVG
for (const [name, style, expectSvg] of [
  ["as it is", { images: "original" }, async (image, canvas) => {
    await expect(image).toHaveAttribute("src", /^data:image\/svg/);
    await expect(image).toHaveCSS("image-rendering", "auto");
    await expect(canvas).toBeHidden();
  }],
  ["with pixels", {}, async (image, canvas) => {
    await expect(canvas).toBeVisible();
    await expect(image).toBeHidden();
  }],
]) {
  test(`the game shows a PNG, and then an SVG ${name}`, async ({ game }) => {
    await game.open();
    await playStory(game, style, { "toolshed-initial": await createPng(game.page, 100, 50, "#ff0000") });
    const image = game.page.locator("#picture-image");
    const canvas = game.page.locator("#picture-canvas");
    await game.command("look");
    await expect.poll(() => image.evaluate((img) => img.naturalWidth)).toBe(100);
    await expect(image).toHaveCSS("image-rendering", "pixelated"); // it is enlarged
    await expect(canvas).toBeHidden();
    expect(await image.boundingBox()).toMatchObject({ width: 800, height: 450 });
    await game.command("inventory");
    await expect(image).toBeHidden();
    await game.command("open door");
    await expectSvg(image, canvas);
  });
}
