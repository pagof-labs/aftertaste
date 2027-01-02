// The transcript of a game: what is in the file, and the button of the start page
import fs from "node:fs";
import { test, expect, storyPath } from "./fixtures.js";
import packageJson from "../../package.json" with { type: "json" };

const button = (page) => page.getByRole("button", { name: "Save transcript" });

/** Runs what saves the transcript, and returns the text of the file */
async function save({ page }, action) {
  const downloading = page.waitForEvent("download");
  await action();
  const download = await downloading;
  return { name: download.suggestedFilename(), text: fs.readFileSync(await download.path(), "utf8") };
}

test("the transcript has all that was typed and printed", async ({ game }) => {
  await game.start("test.zip");
  await game.command("look");
  await game.command("xyzzy");
  const { name, text } = await save(game, () => game.command("transcript"));
  expect(name).toMatch(/^.+-transcript\.txt$/);
  expect(text).toContain(`\nAftertaste ${packageJson.version}\n`);
  // the animation with the title is not there: the intro comes just after the first lines
  expect(text).toMatch(
    /^Never let a water imp drive you home .+\nby rik72\nAftertaste .+\n.+\n\nYou find yourself slowly/,
  );
  expect(text).toMatch(/\n> look\n[^>]*toolshed/);
  expect(text).toContain('\n> xyzzy\nI don\'t know how to "xyzzy".\n> transcript\n');
  // what the terminal shows only for a while
  expect(text).not.toContain("Press ENTER");
  expect(text).not.toContain("\u00a0");
  expect(text).not.toContain("\n\n\n");
  await expect(game.history).toContainText("Transcript saved.");
});

test("the start page saves the transcript of the last game", async ({ game, dialogs }) => {
  const { page } = game;
  await game.open();
  await expect(button(page)).toBeHidden();
  await game.start("test.zip");
  await game.command("xyzzy");
  dialogs.expect(/./);
  await game.command("restart");
  await game.command("look");
  dialogs.expect(/./);
  await game.type("quit");
  await expect(button(page)).toBeVisible();
  const first = await save(game, () => button(page).click());
  expect(first.text).toMatch(/> xyzzy[^]*> restart[^]*> look[^]*> quit/);

  // without loading the page again, another story has its own
  await game.chooseStory(storyPath("test_ja.zip"));
  await game.skipIntro();
  const second = await save(game, () => game.command("トランスクリプト"));
  expect(second.text).not.toContain("xyzzy");
  expect(second.text).toContain("> トランスクリプト");
});
