// The game scripts: writing them, and running them in a game while the builder shows its state
import fs from "node:fs";
import { test, expect, GamePage } from "./fixtures.js";

const editor = (page) => page.getByRole("textbox", { name: "Game script" });
const fileName = (page) => page.getByRole("textbox", { name: "Script file name" });
const panel = (page) => page.getByRole("region", { name: "Debugger", exact: true });
const running = (page) => panel(page).getByRole("textbox", { name: "Running script" });
/** One of the icons, which are the same on both pages */
const control = (page, name) => page.locator(".debug-controls").getByRole("button", { name, exact: true });
/** The line of the run position */
const position = (page) => panel(page).locator(".cm-next");
const lines = (page) => running(page).locator(".cm-line");
const done = (page) => panel(page).locator(".cm-done:visible");

const question = (page) => page.getByRole("dialog", { name: "Save the script?" });

/** Ends a session whose script was not saved */
async function exit(page) {
  await control(page, "Exit").click();
  await question(page).getByRole("button", { name: "Don't save" }).click();
  await expect(panel(page)).toBeHidden();
}

async function openModal(builder) {
  await builder.menu("Story", "Debug");
  await expect(editor(builder.page)).toBeVisible();
}

async function start(builder, context, commands) {
  await builder.start("test.zip");
  await openModal(builder);
  await editor(builder.page).fill(commands.join("\n"));
  return debug(builder, context);
}

async function debug({ page }, context) {
  // the tab of the previous game is used again
  const opening = context.pages().find((other) => other !== page) ?? context.waitForEvent("page");
  await page.getByRole("button", { name: "Start debugging" }).click();
  const game = new GamePage(await opening);
  await expect(panel(page)).toBeVisible();
  await game.waitForPrompt();
  return game;
}

test("a script runs one command at a time, also with an open form", async ({ builder, context }) => {
  const { page, modal } = builder;
  const game = await start(builder, context, ["# the door", "look", "open door", "inventory"]);
  await expect(position(page)).toHaveText("look");
  await expect(game.page.locator("#live-next-command")).toHaveText("look");
  await control(page, "Next command").click();
  await expect(position(page)).toHaveText("open door");
  await expect(game.history).toContainText("> look");
  await expect(done(page)).toHaveCount(1);

  await builder.openFolders();
  await builder.edit("toolshed");
  const status = modal.getByLabel("Location status");
  await expect(status.locator("option:checked")).toHaveText("initial");
  await control(page, "Next command").click();
  await expect(status.locator("option:checked")).toHaveText("door.opened");
  await expect(modal).toBeVisible();
  // the form does not take the focus back
  await expect(control(page, "Next command")).toBeFocused();
  // nor while the user writes
  await lines(page).last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" # x");
  await expect(lines(page).nth(3)).toHaveText("inventory # x");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Backspace");
  await expect(lines(page).nth(3)).toHaveText("inventory");

  // the game has the same controls
  await control(game.page, "Next command").click();
  await expect(game.history).toContainText("> inventory");
  // the blank line which is added at the end
  await expect(lines(page)).toHaveCount(5);
  await expect(position(page)).toHaveText("");
  await expect(control(page, "Next command")).toHaveAttribute("aria-disabled", "true");
  await expect(control(game.page, "Next command")).toBeDisabled();
  await expect(game.page.locator("#live-next-command")).toHaveText("");
});

test("a script stops at a failure and at a breakpoint, and starts again", async ({ builder, context }) => {
  const { page } = builder;
  const game = await start(builder, context, ["take cans of paint", "take moon # why not?", "open door", "restart", "look"]);
  // the line number adds a breakpoint
  await panel(page).locator(".cm-lineNumbers .cm-gutterElement").filter({ hasText: /^4$/ }).click();
  await expect(panel(page).locator(".cm-breakpoint:visible")).toHaveCount(1);
  await control(page, "Run all").click();
  // the comments say what happened, instead of those which were there
  const failure = "# feedback: I don't know what you're talking about.";
  await expect(panel(page).locator(".cm-failed-line")).toHaveText(`take moon ${failure}`);
  await expect(running(page).locator(".cm-comment")).toHaveText(["# feedback: Under one of the cans you spot a small note on paper. You feel encumbered. # transition: that cans of paint can be heavy", failure]);
  await expect(position(page)).toHaveText("open door");

  await control(page, "Run all").click();
  await expect(position(page)).toHaveText("restart");
  await expect(game.history).toContainText("> open door");
  // the confirmation is not shown
  await control(page, "Run all").click();
  await expect(position(page)).toHaveText("");
  await expect(game.history).toContainText("Game restarted");

  await control(game.page, "Restart").click();
  await expect(position(page)).toHaveText(/^take cans of paint/);
  await expect(done(page)).toHaveCount(0);
  await control(page, "Next command").click();
  await expect(position(page)).toHaveText(/^take moon/);
  await control(page, "Restart").click();
  await expect(position(page)).toHaveText(/^take cans of paint/);
});

test("Alt+Enter runs the command under the cursor and goes to the next line", async ({ builder, context }) => {
  const { page } = builder;
  const game = await start(builder, context, []);
  await lines(page).first().click();
  await page.keyboard.type("look");
  await page.keyboard.press("Alt+Enter");
  await expect(game.history).toContainText("> look");
  await expect(done(page)).toHaveCount(1);
  // the cursor is on the new line, and an empty one does nothing
  await page.keyboard.press("Alt+Enter");
  await expect(lines(page)).toHaveText(["look", ""]);
  await page.keyboard.type("take moon");
  await page.keyboard.press("Enter");
  await page.keyboard.type("inventory");
  // the line in between is skipped
  await page.keyboard.press("Alt+Enter");
  await expect(game.history).toContainText("> inventory");
  await expect(lines(page)).toHaveText(["look", "take moon", "inventory", ""]);
  await expect(done(page)).toHaveCount(2);
  await expect(game.history).not.toContainText("> take moon");

  // back to a command which was already run, also with the cursor in the middle of it
  await lines(page).first().click();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Alt+Enter");
  await expect(position(page)).toHaveText("take moon");
  await expect(done(page)).toHaveCount(2);
  await page.keyboard.press("Alt+Enter");
  await expect(panel(page).locator(".cm-failed-line")).toHaveText(/^take moon/);
  await expect(position(page)).toHaveText("inventory");
  await expect(lines(page)).toHaveCount(4);
});

test("the arrows show the commands of the script too", async ({ builder, context }) => {
  const game = await start(builder, context, ["look", "@take moon"]);
  await control(builder.page, "Run all").click();
  await expect(position(builder.page)).toHaveText("");
  await game.waitForPrompt();
  await game.command("inventory");
  for (const text of ["inventory", "take moon", "look"]) {
    await game.input.press("ArrowUp");
    await expect(game.input).toHaveValue(text);
  }
});

test("a command after a @ does not stop the script, and is green if it works", async ({ builder, context }) => {
  const { page } = builder;
  await start(builder, context, ["@take moon", "@open door", "inventory"]);
  await control(page, "Run all").click();
  await expect(position(page)).toHaveText("");
  await expect(done(page)).toHaveCount(1);
  await expect(panel(page).locator(".cm-unexpected-line")).toHaveText("@open door");
  await expect(panel(page).locator(".cm-unexpected:visible")).toHaveCount(1);
  await expect(panel(page).locator(".cm-failed-line")).toHaveText(/^@take moon/);
});

test("a line with more commands is one step of the script, and fails if one of them fails", async ({ builder, context }) => {
  const { page } = builder;
  const game = await start(builder, context, ["look. open door", "inventory then take moon. look", "look"]);
  await control(page, "Next command").click();
  await expect(done(page)).toHaveCount(1);
  await expect(game.history).toContainText("> open door");
  await expect(position(page)).toHaveText("inventory then take moon. look");
  // the last command is not executed, and the script stops there
  await control(page, "Run all").click();
  await expect(panel(page).locator(".cm-failed-line")).toHaveText(/^inventory then take moon\. look/);
  await expect(game.history).toContainText("> take moon");
  await expect(position(page)).toHaveText("look");
});

test("the commands typed in the game enter the script, which can be edited", async ({ builder, context, dialogs }) => {
  const { page } = builder;
  const game = await start(builder, context, []);
  await expect(position(page)).toHaveText("");
  await game.command("look");
  await game.command("take moon");
  await game.command("open door");
  await expect(lines(page)).toHaveText(["look", "open door", ""]);
  await expect(done(page)).toHaveCount(2);
  await expect(panel(page).getByText("unsaved changes")).toBeVisible();

  // a new command at the end, and one typed before it
  await lines(page).last().click();
  await page.keyboard.type("inventory");
  await expect(position(page)).toHaveText("inventory");
  await game.command("take cans of paint");
  const commands = ["look", "open door", "take cans of paint # feedback: Under one of the cans you spot a small note on paper. You feel encumbered. # transition: that cans of paint can be heavy", "inventory"];
  await expect(lines(page)).toHaveText(commands);
  await expect(position(page)).toHaveText("inventory");
  await expect(done(page)).toHaveCount(3);

  // a typed restart is not in the script, which runs again to its end
  dialogs.expect(/restart/i, true);
  await game.type("restart");
  await expect(position(page)).toHaveText("look");
  await game.waitForPrompt();
  await control(page, "Run all").click();
  await expect(done(page)).toHaveCount(4);
  await expect(position(page)).toHaveText("");

  // it is still there the next time
  await exit(page);
  await openModal(builder);
  await expect(editor(page)).toContainText("take cans of paint");
});

test("the bar of the debugger has the file of the script, and the controls", async ({ builder, context }, testInfo) => {
  const { page } = builder;
  const game = await start(builder, context, ["look"]);
  const bar = panel(page).locator(".bar");
  await expect(bar).toHaveText(/● LIVE\s*test\.script\s*unsaved changes\s*Save\s*Save as\.\.\.\s*Open game/);
  for (const { page: target } of [builder, game]) {
    const labels = await target.locator(".debug-controls button").evaluateAll((all) => all.map((button) => button.title));
    expect(labels).toEqual(["Run all", "Next command", "Restart", "Exit"]);
  }
  await expect(page.locator("#builderNavbar").getByText(/LIVE|Exit/)).toHaveCount(0);

  const downloading = page.waitForEvent("download");
  await bar.getByRole("button", { name: "Save", exact: true }).click();
  const file = testInfo.outputPath("saved.script");
  await (await downloading).saveAs(file);
  expect(fs.readFileSync(file, "utf8")).toBe("look");
  await expect(bar.getByText("unsaved changes")).toBeHidden();
  // the line which is added at the end is not a change
  await control(page, "Next command").click();
  await expect(lines(page)).toHaveCount(2);
  await expect(bar.getByText("unsaved changes")).toBeHidden();
});

test("the script can be saved when the session ends", async ({ builder, context }, testInfo) => {
  const { page } = builder;
  const game = await start(builder, context, ["look"]);
  // the session can go on
  await control(page, "Exit").click();
  await question(page).getByRole("button", { name: "Cancel" }).click();
  await expect(question(page)).toHaveCount(0);
  await game.command("open door");
  await expect(lines(page).first()).toHaveText("open door");

  const save = async (name) => {
    const downloading = page.waitForEvent("download");
    await question(page).getByRole("button", { name: "Save", exact: true }).click();
    const file = testInfo.outputPath(name);
    await (await downloading).saveAs(file);
    await expect(question(page)).toHaveCount(0);
    await expect(panel(page).getByRole("button", { name: "Exit" })).toHaveCount(0);
    return fs.readFileSync(file, "utf8");
  };
  await control(page, "Exit").click();
  expect(await save("first.script")).toBe("open door\nlook");

  // without changes there is no question
  await openModal(builder);
  await expect(page.locator("#debugModal").getByText("unsaved changes", { exact: true })).toHaveCount(0);
  await debug(builder, context);
  await control(page, "Exit").click();
  await expect(panel(page)).toBeHidden();
  await expect(question(page)).toHaveCount(0);

  // the game ends the session
  await openModal(builder);
  const second = await debug(builder, context);
  await second.command("inventory");
  await control(second.page, "Exit").click();
  expect(await save("second.script")).toBe("inventory\nopen door\nlook");
  await openModal(builder);
  await expect(page.locator("#debugModal").getByText("unsaved changes", { exact: true })).toHaveCount(0);
});

test("the last script is there again, and is saved in a file with its name", async ({ builder, context, dialogs }, testInfo) => {
  const { page } = builder;
  await start(builder, context, ["look", "# end"]);
  await exit(page);

  await builder.start("test.zip");
  await openModal(builder);
  await expect(editor(page)).toContainText("look");
  await expect(editor(page).locator(".cm-comment")).toHaveText("# end");
  await expect(fileName(page)).toHaveValue("test.script");
  await fileName(page).fill("shed");
  await fileName(page).press("Tab");
  await expect(fileName(page)).toHaveValue("shed.script");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("shed.script");
  const file = testInfo.outputPath("other.script");
  await download.saveAs(file);
  expect(fs.readFileSync(file, "utf8")).toBe("look\n# end");
  const changes = page.locator("#debugModal").getByText("unsaved changes", { exact: true });
  await expect(changes).toBeHidden();
  // another name is another file
  await fileName(page).fill("");
  await fileName(page).press("Tab");
  await expect(fileName(page)).toHaveValue("test.script");
  await expect(changes).toBeVisible();

  fs.writeFileSync(file, "inventory\r\nlook\r\n");
  dialogs.expect(/unsaved changes/, true);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open..." }).click();
  await (await chooser).setFiles(file);
  await expect(fileName(page)).toHaveValue("other.script");
  await expect(editor(page)).toContainText("inventory");
  await expect(changes).toBeHidden();

  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(fileName(page)).toHaveValue("test.script");
  await expect(editor(page)).toHaveText("");
});

test("a script with another extension is refused, and the text stays", async ({ builder }) => {
  const { page } = builder;
  await builder.start("test.zip");
  await openModal(builder);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open..." }).click();
  await (await chooser).setFiles({ name: "story.zip", mimeType: "application/zip", buffer: Buffer.from("zip") });
  await expect(page.locator("#debugModal").getByText('"story.zip" is not a .script file')).toBeVisible();
  await expect(fileName(page)).toHaveValue("test.script");
  await expect(editor(page)).toHaveText("");
});

test("the editor suggests the words of the story", async ({ builder }) => {
  const { page } = builder;
  await builder.start("test.zip");
  await openModal(builder);
  await editor(page).click();
  await page.keyboard.type("@inven");
  await expect(page.locator(".cm-tooltip-autocomplete")).toContainText("inventory");
  // closes only the suggestions
  await page.keyboard.press("Escape");
  await expect(page.locator(".cm-tooltip-autocomplete")).toBeHidden();
  await expect(editor(page)).toBeVisible();
});
