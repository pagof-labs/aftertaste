// The folders to publish, created by scripts/package-game.js and scripts/package-all.js
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { test, expect, storyPath, GamePage } from "./fixtures.js";
import { packageGame } from "../../scripts/package-game.js";
import { packageAll } from "../../scripts/package-all.js";

const FOLDER = "/games/packaged/";

/** Creates a package of the game, and opens it as if it were uploaded to a folder of the site. Returns the files which it lacks */
async function openPackage(page, testInfo, story) {
  const output = testInfo.outputPath("package");
  await packageGame(output, story && path.resolve(storyPath("."), story));
  const missing = await servePackage(page, output);
  await page.goto(FOLDER);
  return missing;
}

/**
 * Serves a package in a folder of the site, and nothing else, as without the network. Returns the files which it lacks, as they
 * are requested, with the addresses of the other sites
 */
async function servePackage(page, output) {
  const missing = [];
  await page.context().route(/^https?:/, (route) => {
    const { origin, pathname, href } = new URL(route.request().url());
    if (origin !== "http://localhost:5500") {
      missing.push(href);
      return route.abort();
    }
    const file = path.join(output, pathname.replace(FOLDER, "") || "index.html");
    if (!pathname.startsWith(FOLDER) || !fs.existsSync(file)) {
      missing.push(pathname);
      return route.fulfill({ status: 404 });
    }
    // the bundles with the counters
    if (process.env.COVERAGE && file.endsWith("-bundle.js")) return route.fallback();
    return route.fulfill({ path: file });
  });
  return missing;
}

/** The fonts and the bundles of a package */
const listOptional = (testInfo) =>
  fs
    .readdirSync(testInfo.outputPath("package"), { recursive: true })
    .map((file) => path.basename(file))
    .filter((file) => /\.ttf$|-bundle\.js$/.test(file))
    .sort();

/** Saves a copy of test.zip with a style, and returns its path */
async function createStyledStory(testInfo, style) {
  const zip = await JSZip.loadAsync(fs.readFileSync(storyPath("test.zip")));
  const [entry] = zip.file(/^[^/]+\/story\.json$/);
  zip.file(entry.name, JSON.stringify({ ...JSON.parse(await entry.async("string")), style }));
  const file = testInfo.outputPath("styled.zip");
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
  return file;
}

/** Checks that the zip next to a package contains its folder, with the same files */
async function expectZip(output) {
  const zip = await JSZip.loadAsync(fs.readFileSync(`${output}.zip`));
  const files = fs
    .readdirSync(output, { recursive: true })
    .filter((file) => fs.statSync(path.join(output, file)).isFile());
  const names = files.map((file) => `${path.basename(output)}/${file}`);
  expect(
    zip
      .file(/./)
      .map(({ name }) => name)
      .sort(),
  ).toEqual(names.sort());
  for (const file of files) {
    const content = await zip.file(`${path.basename(output)}/${file}`).async("nodebuffer");
    expect(content.equals(fs.readFileSync(path.join(output, file))), file).toBe(true);
  }
}

test("a packaged game without a story loads one from a file", async ({ game }, testInfo) => {
  const missing = await openPackage(game.page, testInfo);
  // the player can load any story
  expect(listOptional(testInfo)).toEqual([
    "PixelifySans-Regular.ttf",
    "PressStart2P-Regular.ttf",
    "VT323-Regular.ttf",
    "game-bundle.js",
    "main-bundle.js",
    "svg-bundle.js",
  ]);
  await expect(game.page.locator("#start")).toBeVisible();
  await expect(game.page.getByRole("button", { name: "Open the builder" })).toHaveCount(0);
  await game.chooseStory(storyPath("test_ja.zip"));
  await game.skipIntro();
  expect(await game.command("花を取る")).toContain("花を手に入れました。");
  expect(missing).toEqual([]);
});

test("a packaged game with a story starts it, and plays it again after the end", async ({
  game,
  dialogs,
}, testInfo) => {
  const { page } = game;
  const missing = await openPackage(page, testInfo, "test_ja.zip");
  // it has no images
  expect(listOptional(testInfo)).toEqual(["VT323-Regular.ttf", "game-bundle.js", "main-bundle.js"]);
  await game.skipIntro();
  await game.command("花を取る");

  dialogs.expect(/./);
  await game.type("quit");
  const playAgain = page.getByRole("button", { name: "Play again" });
  await expect(playAgain).toBeVisible();
  await expect(page.getByRole("button", { name: "Save transcript" })).toBeVisible();
  await expect(page.getByRole("button")).toHaveCount(2);
  await playAgain.click();
  await game.skipIntro();
  expect(await game.command("持ち物")).not.toContain("花");
  expect(missing).toEqual([]);
});

for (const [name, style, files, picture] of [
  ["its default style", {}, ["VT323-Regular.ttf", "game-bundle.js", "main-bundle.js", "svg-bundle.js"], "canvas"],
  ["a font of the device, and images as they are", { font: "georgia", images: "original" }, ["game-bundle.js", "main-bundle.js"], "image"],
]) {
  test(`a packaged story has only the files which it needs: ${name}`, async ({ game, dialogs }, testInfo) => {
    const { page } = game;
    const missing = await openPackage(page, testInfo, await createStyledStory(testInfo, style));
    expect(listOptional(testInfo)).toEqual(files);
    await game.skipIntro();
    await game.command("look");
    await expect(page.locator(`#picture-${picture}`)).toBeVisible();

    dialogs.expect(/./);
    await game.type("quit");
    await expect(page.getByRole("button", { name: "Play again" })).toBeVisible();
    await expect(page.locator("body")).toHaveCSS("font-family", style.font ? "Georgia, serif" : /^"?VT323/);
    await page.evaluate(() => document.fonts.ready);
    expect(missing).toEqual([]);
  });
}

test("a packaged game whose story cannot be loaded lets the player try again", async ({ game, dialogs }, testInfo) => {
  const { page } = game;
  let isBroken = true;
  dialogs.expect(/^Unable to load the story: 503/);
  // registered on the page, so it comes before the routes of the context
  await page.route("**/story.zip", (route) => (isBroken ? route.fulfill({ status: 503 }) : route.fallback()));
  await openPackage(page, testInfo, "test_ja.zip");
  const playAgain = page.getByRole("button", { name: "Play again" });
  await expect(playAgain).toBeVisible();
  isBroken = false;
  await playAgain.click();
  await game.skipIntro();
});

test("the web bundle downloaded from the builder starts the open story", async ({ builder }, testInfo) => {
  const { page } = builder;
  await builder.open();
  await builder.chooseStory(storyPath("test_ja.zip"));
  await expect(builder.title).not.toHaveValue("");
  await builder.setTitle("Not saved yet");

  const downloading = page.waitForEvent("download");
  await builder.menu("Story", "Download web bundle");
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("test_ja-bundle.zip");
  await expect(builder.lastToast).toContainText("test_ja-bundle.zip");
  // the story itself is still not saved
  await expect(builder.saveZipButton).toBeVisible();

  const output = testInfo.outputPath("package");
  const zip = await JSZip.loadAsync(fs.readFileSync(await download.path()));
  for (const file of zip.file(/./)) {
    const target = path.join(output, file.name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, await file.async("nodebuffer"));
  }
  // the same files as the command
  const expected = testInfo.outputPath("expected");
  await packageGame(expected, storyPath("test_ja.zip"));
  await expectZip(expected);
  const list = (folder) => fs.readdirSync(folder, { recursive: true }).sort();
  expect(list(output)).toEqual(list(expected));
  expect(fs.readFileSync(path.join(output, "LICENSE"))).toEqual(fs.readFileSync("LICENSE"));
  expect(fs.readFileSync(path.join(output, "index.html"))).toEqual(fs.readFileSync(path.join(expected, "index.html")));

  const missing = await servePackage(page, output);
  const played = new GamePage(await page.context().newPage());
  await played.page.goto(FOLDER);
  await expect(played.history).toContainText("Not saved yet");
  await played.skipIntro();
  expect(await played.command("花を取る")).toContain("花を手に入れました。");
  expect(missing).toEqual([]);
});

test("a web bundle which cannot be created shows why", async ({ builder, dialogs }) => {
  await builder.start("test.zip");
  await builder.page.route("**/game-bundle.js", (route) => route.fulfill({ status: 503 }));
  dialogs.expect(/^Unable to create the web bundle: game-bundle\.js: 503/);
  const dialog = builder.page.waitForEvent("dialog");
  await builder.menu("Story", "Download web bundle");
  await dialog;
});

test("the package of the whole software has the game and the builder, which open each other", async ({
  game,
  builder,
  context,
}, testInfo) => {
  const { page } = game;
  const output = testInfo.outputPath("package");
  await packageAll(output);
  await expectZip(output);
  const missing = await servePackage(page, output);

  await page.goto(FOLDER);
  const openingBuilder = context.waitForEvent("page");
  await page.getByRole("button", { name: "Open the builder" }).click();
  const builderTab = await openingBuilder;
  await expect(builderTab.getByText("No story loaded")).toBeVisible();
  expect(new URL(builderTab.url()).pathname).toBe(`${FOLDER}builder.html`);

  await page.goto(`${FOLDER}builder.html`);
  await builder.chooseStory(storyPath("test_ja.zip"));
  await expect(builder.title).not.toHaveValue("");
  // the icons
  expect(await page.evaluate(async () => (await document.fonts.load("16px bootstrap-icons")).length)).toBe(1);
  const openingGame = context.waitForEvent("page");
  await builder.menu("Story", "Play");
  const played = new GamePage(await openingGame);
  await played.skipIntro();
  expect(await played.command("花を取る")).toContain("花を手に入れました。");
  expect(missing).toEqual([]);
});

test("a file which is not a story is not packaged, and the previous package is kept", async ({}, testInfo) => {
  const output = testInfo.outputPath("package");
  fs.mkdirSync(output);
  fs.writeFileSync(path.join(output, "index.html"), "previous");
  fs.writeFileSync(`${output}.zip`, "previous zip");
  const wrong = testInfo.outputPath("wrong.zip");
  fs.writeFileSync(wrong, "not a zip");
  await expect(packageGame(output, wrong)).rejects.toThrow();
  expect(fs.readFileSync(path.join(output, "index.html"), "utf8")).toBe("previous");
  expect(fs.readFileSync(`${output}.zip`, "utf8")).toBe("previous zip");
});
