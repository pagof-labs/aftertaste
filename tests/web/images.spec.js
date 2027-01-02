import { readFile } from "node:fs/promises";
import { test, expect } from "./fixtures.js";

// All the images of the story have this width
const SAVED_WIDTH = 720;

test.beforeEach(async ({ builder }) => {
  await builder.start("test.zip");
  await builder.openFolders();
});

/** An SVG file whose width tells which image is shown. The title, which is not ASCII, checks the encoding too */
const svg = (width) => ({
  name: `width-${width}.svg`,
  mimeType: "image/svg+xml",
  buffer: Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="50"><title>città 庭</title></svg>`,
  ),
});

/** The section with the image of a status, in the form which is open */
async function showImage(builder, status = "initial") {
  return (await builder.openStatus(status, "Image")).locator(".accordion-collapse.show");
}

const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const thumbnail = (section) => button(section, "Open image in full size").locator("img");

/** Checks which image is shown, once it is decoded */
const expectWidth = (image, width) => expect.poll(() => image.evaluate((img) => img.naturalWidth)).toBe(width);

async function expectNoImage(section) {
  await expect(section.getByText("No image", { exact: true })).toBeVisible();
  await expect(thumbnail(section)).toHaveCount(0);
  await expect(button(section, "Remove Image")).toHaveCount(0);
}

async function setImage(section, file) {
  const chooser = section.page().waitForEvent("filechooser");
  await button(section, "Set Image").click();
  await (await chooser).setFiles(file);
}

test("the saved image is shown, and opens in full size", async ({ builder }) => {
  await builder.edit("garden");
  const section = await showImage(builder);
  await expectWidth(thumbnail(section), SAVED_WIDTH);
  const { height } = await thumbnail(section).boundingBox();
  expect(height).toBeLessThanOrEqual(100);

  await thumbnail(section).click();
  const fullSize = builder.page.locator("img.img-fluid");
  await expect(fullSize).toBeVisible();
  await expectWidth(fullSize, SAVED_WIDTH);
  expect((await fullSize.boundingBox()).height).toBeGreaterThan(height);

  await button(fullSize.locator(".."), "Close").click();
  await expect(fullSize).toHaveCount(0);
  await expect(builder.modal).toBeVisible();
  await expect(builder.saveButton()).toBeDisabled();
});

test("the images are shown as the game draws them: only their black has the color of the theme", async ({ builder }) => {
  const colors = ["#000000", "#ff0000", "#0000ff", "#100000", "#f0f0f0"];
  const rects = colors.map((color, i) => `<rect x="${i * 20}" width="20" height="50" fill="${color}"/>`).join("");
  await builder.edit("garden");
  const section = await showImage(builder);
  await setImage(section, {
    ...svg(120),
    buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="50">${rects}</svg>`),
  });
  await expectWidth(thumbnail(section), 120);
  await expect(thumbnail(section)).toHaveCSS("border-radius", "0px");

  /** The colors on the screen, in the middle of each rectangle and of the empty part after them */
  const getColors = async (image) => {
    const png = (await image.screenshot()).toString("base64");
    return image.evaluate(async (img, png) => {
      const shot = new Image();
      shot.src = `data:image/png;base64,${png}`;
      await shot.decode();
      const context = new OffscreenCanvas(shot.width, shot.height).getContext("2d");
      context.drawImage(shot, 0, 0);
      const { paddingLeft, borderLeftWidth } = getComputedStyle(img);
      const edge = parseFloat(paddingLeft) + parseFloat(borderLeftWidth);
      const step = (shot.width - 2 * edge) / 6;
      return [0, 1, 2, 3, 4, 5].map((i) => {
        const [r, g, b] = context.getImageData(edge + step * (i + 0.5), shot.height / 2, 1, 1).data;
        return `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
      });
    }, png);
  };
  const expected = ["#d0d0d0", ...colors.slice(1), "#000000"];
  await builder.page.mouse.move(0, 0);
  await expect.poll(() => getColors(thumbnail(section))).toEqual(expected);

  await thumbnail(section).click();
  await expect.poll(() => getColors(builder.page.locator("img.img-fluid"))).toEqual(expected);
});

test("Escape closes the image in full size, and then the form", async ({ builder }) => {
  await builder.edit("garden");
  const section = await showImage(builder);
  const fullSize = builder.page.locator("img.img-fluid");
  const { keyboard } = builder.page;

  await thumbnail(section).click();
  await expect(fullSize).toBeVisible();
  await keyboard.press("Escape");
  await expect(fullSize).toHaveCount(0);
  await expect(builder.modal).not.toHaveClass(/hiding/);
  await expect(builder.modal).toBeVisible();

  // also after a click on the image, which moves the focus
  await thumbnail(section).click();
  await fullSize.click();
  await keyboard.press("Escape");
  await expect(fullSize).toHaveCount(0);
  await expect(builder.modal).not.toHaveClass(/hiding/);
  await expect(builder.modal).toBeVisible();

  await keyboard.press("Escape");
  await expect(builder.modal).toBeHidden();
});

test("a new image replaces the saved one, only for its status", async ({ builder }, testInfo) => {
  await builder.edit("garden");
  const section = await showImage(builder);
  await expectWidth(thumbnail(section), SAVED_WIDTH);
  await setImage(section, svg(123));
  await expectWidth(thumbnail(section), 123);
  await builder.save();
  await expect(builder.saveZipButton).toBeVisible();

  await builder.reopen("garden", testInfo);
  const saved = await showImage(builder);
  await expectWidth(thumbnail(saved), 123);
  const source = await thumbnail(saved).getAttribute("src");
  expect(Buffer.from(source.split(",")[1], "base64").toString()).toContain("città 庭");
  await expectWidth(thumbnail(await showImage(builder, "door.opened")), SAVED_WIDTH);
});

test("the image which is shown is downloaded, also if it is unsaved or inherited", async ({ builder, dialogs }) => {
  const download = async (section) => {
    const event = section.page().waitForEvent("download");
    await section.getByRole("link", { name: "Download Image", exact: true }).click();
    const file = await event;
    return { name: file.suggestedFilename(), text: await readFile(await file.path(), "utf8") };
  };

  await builder.edit("garden");
  const section = await showImage(builder);
  await expectWidth(thumbnail(section), SAVED_WIDTH);
  const saved = await download(section);
  expect(saved.name).toBe("garden-initial.svg");
  expect(saved.text).toContain("<svg");

  await setImage(section, svg(123));
  await expectWidth(thumbnail(section), 123);
  const expected = { name: "garden-initial.svg", text: svg(123).buffer.toString() };
  expect(await download(section)).toEqual(expected);

  // the other status has its own image, and shows the inherited one after removing it
  const other = await showImage(builder, "door.opened");
  await expectWidth(thumbnail(other), SAVED_WIDTH);
  expect((await download(other)).name).toBe("garden-door.opened.svg");
  dialogs.expect(/remove this image/, true);
  await button(other, "Remove Image").click();
  await expectWidth(thumbnail(other), 123);
  expect(await download(other)).toEqual(expected);

  await button(other, "Negate").click();
  await expectNoImage(other);
  await expect(other.getByRole("link", { name: "Download Image" })).toHaveCount(0);
});

test("an image is removed after a confirmation", async ({ builder, dialogs }, testInfo) => {
  await builder.edit("garden");
  const section = await showImage(builder);
  dialogs.expect(/remove this image/, false);
  await button(section, "Remove Image").click();
  await expectWidth(thumbnail(section), SAVED_WIDTH);
  await expect(builder.saveButton()).toBeDisabled();

  dialogs.expect(/remove this image/, true);
  await button(section, "Remove Image").click();
  await expectNoImage(section);
  await builder.save();

  await builder.reopen("garden", testInfo);
  await expectNoImage(await showImage(builder));
  await expectWidth(thumbnail(await showImage(builder, "door.opened")), SAVED_WIDTH);
});

test("a file which is not an SVG is refused", async ({ builder, dialogs }) => {
  await builder.edit("garden");
  const section = await showImage(builder);
  dialogs.expect(/select an SVG file/);
  await setImage(section, { ...svg(123), name: "garden.png", mimeType: "image/png" });
  await expectWidth(thumbnail(section), SAVED_WIDTH);
  await expect(builder.saveButton()).toBeDisabled();
});

test("a cloned status has its own copy of the image", async ({ builder }, testInfo) => {
  await builder.edit("garden");
  await builder.addStatus("initial");
  await builder.status().getByLabel("Label", { exact: true }).fill("night");
  await expectWidth(thumbnail(await showImage(builder, "night")), SAVED_WIDTH);
  // changing the original does not change the copy
  const original = await showImage(builder);
  await setImage(original, svg(123));
  await expectWidth(thumbnail(original), 123);
  await builder.save();

  await builder.reopen("garden", testInfo);
  await expectWidth(thumbnail(await showImage(builder, "night")), SAVED_WIDTH);
  await expectWidth(thumbnail(await showImage(builder)), 123);
});

test("closing the form discards a new image", async ({ builder, dialogs }) => {
  await builder.edit("garden");
  const section = await showImage(builder);
  await setImage(section, svg(123));
  await expectWidth(thumbnail(section), 123);
  await expect(builder.saveButton()).toBeEnabled();
  dialogs.expect(/You have unsaved changes/);
  await builder.close();

  await builder.edit("garden");
  await expectWidth(thumbnail(await showImage(builder)), SAVED_WIDTH);
  await expect(builder.saveButton()).toBeDisabled();
  await builder.expectNoChanges();
});

test("a location keeps its images when it is renamed", async ({ builder }, testInfo) => {
  await builder.edit("garden");
  await setImage(await showImage(builder), svg(123));
  await builder.modal.getByLabel("Unique name", { exact: true }).fill("park");
  await expectWidth(thumbnail(await showImage(builder)), 123);
  await builder.save();

  await builder.reopen("park", testInfo);
  await expectWidth(thumbnail(await showImage(builder)), 123);
  await expectWidth(thumbnail(await showImage(builder, "door.opened")), SAVED_WIDTH);
});

/** A PNG of one color, as a file which the user can choose */
async function png(page, width, height, color) {
  const data = await page.evaluate(
    ([width, height, color]) => {
      const canvas = Object.assign(document.createElement("canvas"), { width, height });
      const context = canvas.getContext("2d");
      context.fillStyle = color;
      context.fillRect(0, 0, width, height);
      return canvas.toDataURL("image/png").split(",")[1];
    },
    [width, height, color],
  );
  return { name: `${width}.png`, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

async function setImageStyle(builder, value) {
  await builder.openStoryForm();
  await builder.openSection("Style of the game", builder.storyForm);
  await builder.storyForm.getByLabel("Images", { exact: true }).selectOption(value);
  await builder.saveStoryForm();
}

test("a story can have images of other types, which are checked and keep their type", async ({ builder, dialogs }, testInfo) => {
  const { page } = builder;
  await setImageStyle(builder, "original");
  await builder.edit("toolshed");
  const section = await showImage(builder);
  dialogs.expect(/select an image: svg, png/);
  await setImage(section, { ...svg(1), name: "a.txt" });
  dialogs.expect(/the file is damaged/);
  await setImage(section, { ...svg(1), name: "a.png" });
  await setImage(section, await png(page, 100, 50, "#ff0000"));
  await expectWidth(thumbnail(section), 100);
  await expect(thumbnail(section)).toHaveCSS("filter", "none");
  await builder.save();

  await builder.reopen("toolshed", testInfo);
  const saved = await showImage(builder);
  await expectWidth(thumbnail(saved), 100);
  const downloading = page.waitForEvent("download");
  await saved.getByRole("link", { name: "Download Image", exact: true }).click();
  expect((await downloading).suggestedFilename()).toBe("toolshed-initial.png");
  await builder.close();

  // going back to the SVG drawn with pixels does not lose it
  await setImageStyle(builder, "pixels");
  await builder.openStoryForm();
  await expect(builder.storyForm.getByText("1 image is not SVG")).toBeVisible();
});
