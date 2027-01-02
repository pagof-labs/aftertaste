import { test, expect } from "./fixtures.js";
import packageJson from "../../package.json" with { type: "json" };

const TOOLSHED = "You find yourself in a cramped and cluttered toolshed.";

test("a story is played from its zip", async ({ game }) => {
  await game.start("test.zip");
  await expect(game.page.locator("#start")).toBeHidden();
  await expect(game.input).toBeFocused();
  await expect(game.history).toContainText("Never let a water imp drive you home");
  await expect(game.history).toContainText(TOOLSHED);
  await expect(game.page.locator("#picture-canvas")).toBeVisible();

  expect(await game.command("look")).toContain(TOOLSHED);
  expect(await game.command("xyzzy")).toContain('I don\'t know how to "xyzzy".');
});

test("the picture leaves its room to the texts at the next command, until look", async ({ game }) => {
  const picture = game.page.locator("#picture");
  await game.start("test.zip");
  await expect(picture).toBeVisible();
  await game.command("inventory");
  await expect(picture).toBeHidden();
  await expect(game.history).not.toHaveClass(/picture-padding/);
  await game.command("look");
  await expect(picture).toBeVisible();
  await expect(game.page.locator("#picture-canvas")).toBeVisible();
  await expect(game.history).toHaveClass(/picture-padding/);
});

test("the start page shows the version", async ({ game }) => {
  await game.open();
  const version = game.page.locator("#version");
  await expect(version).toBeVisible();
  await expect(version).toHaveText(`v${packageJson.version}`);
  await expect(version.getByRole("link", { name: "Aftertaste on GitHub" })).toHaveAttribute(
    "href",
    `${packageJson.homepage}/tree/${packageJson.version}`,
  );
  await game.start("test.zip");
  await expect(version).toBeHidden();
});

test("an empty input is ignored", async ({ game }) => {
  await game.start("test.zip");
  const lines = await game.history.locator("p").count();
  await game.type("   ");
  await expect(game.input).toHaveValue("");
  // if it had been sent, its answer would come before this one
  await game.command("look");
  expect((await game.history.locator("p").allTextContents())[lines]).toContain("look");
});

test("the arrows show the commands already typed", async ({ game }) => {
  await game.start("test.zip");
  for (const command of ["look", "x tools", "x tools", "xyzzy"]) await game.command(command);
  await game.input.fill("take");
  // the same command twice in a row is only one, and the first one is the last which is shown
  for (const [key, text] of [
    ["ArrowUp", "xyzzy"],
    ["ArrowUp", "x tools"],
    ["ArrowUp", "look"],
    ["ArrowUp", "look"],
    ["ArrowDown", "x tools"],
    ["ArrowDown", "xyzzy"],
    ["ArrowDown", "take"],
    ["ArrowDown", "take"],
  ]) {
    await game.input.press(key);
    await expect(game.input).toHaveValue(text);
  }
  // it can be changed, with the cursor at its end
  await game.input.press("ArrowUp");
  await game.input.press("ArrowUp");
  await game.input.press("Backspace");
  await expect(game.input).toHaveValue("x tool");
  await game.input.fill("x tools");
  await game.input.press("Enter");
  await expect(game.history).toContainText("You examine the tools.");
  // the same text was already there: the prompt is emptied when it is closed, and shown when it is open again
  await expect(game.input).toHaveValue("");
  await game.waitForPrompt();
  await game.input.press("ArrowUp");
  await expect(game.input).toHaveValue("x tools");
});

test("a Japanese story is played in Japanese", async ({ game }) => {
  await game.start("test_ja.zip");
  expect(await game.command("花を取る")).toContain("花を手に入れました。");
  expect(await game.command("持ち物")).toContain("現在の持ち物：花。");
});

test("a restart asks for a confirmation", async ({ game, dialogs }) => {
  await game.start("test_ja.zip");
  await game.command("花を取る");

  dialogs.expect(/./, false);
  await game.command("最初から");
  expect(await game.command("持ち物")).toContain("花");

  dialogs.expect(/./, true);
  await game.command("最初から");
  expect(await game.command("持ち物")).not.toContain("花");
});

test("a saved game is loaded from its file", async ({ game }, testInfo) => {
  const { page } = game;
  await game.start("test_ja.zip");
  await game.command("花を取る");

  const downloading = page.waitForEvent("download");
  await game.command("セーブ");
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/-game\.save$/);
  const file = testInfo.outputPath("game.save");
  await download.saveAs(file);

  await game.start("test_ja.zip");
  expect(await game.command("持ち物")).not.toContain("花");
  const chooser = page.waitForEvent("filechooser");
  await game.type("ロード");
  await (await chooser).setFiles(file);
  await expect(game.input).toHaveValue("");
  await game.waitForPrompt();
  expect(await game.command("持ち物")).toContain("花");
});

test("a file which is not a story is refused", async ({ game, dialogs }) => {
  await game.open();
  const alerted = game.page.waitForEvent("dialog");
  dialogs.expect(/^Unable to load the story: /);
  await game.chooseStory({ name: "wrong.zip", mimeType: "application/zip", buffer: Buffer.from("not a zip") });
  await alerted;
  await expect(game.page.locator("#start")).toBeVisible();
  await expect(game.page.locator("#terminal")).toBeHidden();
});

test("a story with another extension is refused", async ({ game, dialogs }) => {
  await game.open();
  const alerted = game.page.waitForEvent("dialog");
  dialogs.expect(/^Unable to load the story: "story\.txt" is not a \.zip file$/);
  await game.chooseStory({ name: "story.txt", mimeType: "text/plain", buffer: Buffer.from("text") });
  await alerted;
  await expect(game.page.locator("#start")).toBeVisible();
});

test("a saved game with another extension is refused, and the game goes on", async ({ game, dialogs }) => {
  await game.start("test.zip");
  dialogs.expect(/^Unable to load the saved game: "game\.txt" is not a \.save file$/);
  const chooser = game.page.waitForEvent("filechooser");
  await game.type("load");
  await (await chooser).setFiles({ name: "game.txt", mimeType: "text/plain", buffer: Buffer.from("text") });
  await expect(game.history).toContainText("Load saved game aborted.");
  await game.waitForPrompt();
  expect(await game.command("inventory")).not.toBe("");
});

test("the builder is opened in a new tab from the start screen", async ({ game }) => {
  await game.open();
  const popup = game.page.waitForEvent("popup");
  await game.page.getByRole("button", { name: "Open the builder" }).click();
  await expect(await popup).toHaveURL(/\/builder\.html$/);
  await expect(game.page.locator("#start")).toBeVisible();
});
