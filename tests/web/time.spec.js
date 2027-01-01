// What happens when a turn passes, without a command
import { test, expect, GamePage } from "./fixtures.js";

test.beforeEach(async ({ builder }) => {
  await builder.start("test-consequences.zip");
  await builder.openFolders();
});

const field = (scope, label) => scope.getByLabel(label, { exact: true });
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const group = (actions) =>
  actions.locator(".list-group").filter({ has: actions.page().getByText("a turn passes", { exact: true }) });

/** Opens a new consequence in an open status, for when a turn passes */
async function addTimed(actions) {
  await button(actions, "Add Consequence").last().click();
  await field(actions, "Action").selectOption({ label: "a turn passes" });
}

/** The lamp consumes a token at each turn */
async function writeLamp(builder) {
  await builder.edit("lamp");
  const actions = await builder.openStatus("initial", "Consequences");
  await addTimed(actions);
  await expect(actions.getByText("wherever this thing is")).toBeVisible();
  await expect(actions.getByText("The player reads it only if they can see this thing")).toBeHidden();
  await field(actions, "Target").selectOption({ label: "variable" });
  await field(actions, "Variable").selectOption({ label: "tokens" });
  await field(actions, "Operation").selectOption({ label: "subtract" });
  await field(actions, "Value").fill("1");
  await field(actions, "Feedback").fill("The lamp eats a token: {tokens} left.");
  await expect(actions.getByText("The player reads it only if they can see this thing")).toBeVisible();
  await button(actions, "Add condition on a variable").click();
  await expect(field(actions, "Otherwise, answer")).toHaveCount(0);
  const condition = actions.getByRole("group", { name: "only if 1" });
  await field(condition, "Variable").selectOption({ label: "tokens" });
  await field(condition, "Value").fill("4");
  return actions;
}

test("a turn passes: the author writes it, and it happens in the game", async ({ builder, page }, testInfo) => {
  const actions = await writeLamp(builder);
  await page.screenshot({ path: testInfo.outputPath("form.png") });
  await button(actions, "Done").click();
  const expectConsequence = async (scope) => {
    await expect(group(scope)).toContainText("if tokens >= 4");
    await expect(group(scope)).toContainText("variable tokens: subtract 1");
  };
  await expectConsequence(actions);
  await button(actions, "Add Consequence to a turn passes").click();
  await expect(actions.getByText("When a turn passes wherever this thing is")).toBeVisible();
  await button(actions, "Cancel").click();
  await page.screenshot({ path: testInfo.outputPath("list.png") });
  await builder.save();

  const zip = await builder.saveZip(testInfo);
  await builder.edit("lamp");
  await expectConsequence(await builder.openStatus("initial", "Consequences"));
  await expect(builder.saveButton()).toBeDisabled();
  await builder.close();

  const game = new GamePage(page);
  await game.open();
  await game.chooseStory(zip);
  await game.skipIntro();
  // in this story "wait" has a consequence of its own, which comes before
  expect(await game.command("wait")).toMatch(/^Time passes\.\n[^]*\nThe lamp eats a token: 4 left\.$/);
  expect(await game.command("wait")).toContain("The lamp eats a token: 3 left.");
  expect(await game.command("wait")).not.toContain("The lamp eats");
});

test("a turn passes: a status inherits what happens, and can negate it", async ({ builder }) => {
  await builder.edit("chest");
  let actions = await builder.openStatus("initial", "Consequences");
  await addTimed(actions);
  await field(actions, "Target").selectOption({ label: "this" });
  await field(actions, "Feedback").fill("The chest creaks.");
  await button(actions, "Done").click();

  actions = await builder.openStatus("open", "Consequences");
  await expect(group(actions)).toContainText("The chest creaks.");
  await button(group(actions), "Negate").click();
  await expect(button(group(actions), "Restore inherited")).toBeVisible();
  await builder.save();

  await builder.edit("chest");
  actions = await builder.openStatus("open", "Consequences");
  await expect(button(group(actions), "Restore inherited")).toBeVisible();
  await button(group(actions), "Restore inherited").click();
  await expect(button(group(actions), "Negate")).toBeVisible();
  await builder.save();
});

test("a turn passes: the action of a consequence can change from a verb, and back", async ({ builder }) => {
  await builder.edit("chest");
  const actions = await builder.openStatus("initial", "Consequences");
  await addTimed(actions);
  await field(actions, "Target").selectOption({ label: "this" });
  await field(actions, "Action").selectOption({ label: "push" });
  await button(actions, "Done").click();
  await expect(actions.getByText("push this", { exact: true })).toBeVisible();
  await expect(group(actions)).toHaveCount(0);
  await builder.save();
});

test("a turn passes: the debugger shows what happened", async ({ builder, context }) => {
  const { page } = builder;
  await button(await writeLamp(builder), "Done").click();
  await builder.save();
  await builder.menu("Story", "Debug");
  const opening = context.waitForEvent("page");
  await button(page, "Start debugging").click();
  const game = new GamePage(await opening);
  await game.waitForPrompt();
  const tokens = page.getByRole("list", { name: "Variables" }).getByRole("listitem").filter({ hasText: "tokens" });
  await expect(tokens).toHaveText(/^tokens\s*5$/);
  await game.command("wait");
  await expect(tokens).toHaveText(/^tokens\s*4$/);
});

test("as soon as: the author writes it, and it happens in the game", async ({ builder, page }, testInfo) => {
  const asSoonAs = (scope) =>
    scope.locator(".list-group").filter({ has: page.getByText("as soon as", { exact: true }) });
  await builder.edit("lamp");
  const actions = await builder.openStatus("initial", "Consequences");
  await button(actions, "Add Consequence").last().click();
  await field(actions, "Action").selectOption({ label: "as soon as" });
  await field(actions, "Target").selectOption({ label: "this" });
  await field(actions, "Feedback").fill("The lamp flickers.");
  await expect(actions.getByText("Add at least one condition")).toBeVisible();
  await expect(button(actions, "Done")).toBeDisabled();

  await button(actions, "Add condition on a variable").click();
  const condition = actions.getByRole("group", { name: "only if 1" });
  const automatic = field(condition, "Variable").locator('optgroup[label="Automatic"] option');
  await expect(automatic).toHaveText(["location", "turns", "turns in this status"]);
  await field(condition, "Variable").selectOption({ label: "turns in this status" });
  await field(condition, "Value").fill("random(1, 6)");
  await expect(actions.getByText("These conditions cannot be random")).toBeVisible();
  await expect(button(actions, "Done")).toBeDisabled();
  await field(condition, "Value").fill("2");
  await page.screenshot({ path: testInfo.outputPath("form.png") });
  await button(actions, "Done").click();
  await expect(asSoonAs(actions)).toContainText("turns in this status >= 2");
  await expect(asSoonAs(actions)).not.toContainText(/\bif\b/);
  await page.screenshot({ path: testInfo.outputPath("list.png") });

  // the conditions which are changed together have the same rules
  await button(asSoonAs(actions), "Edit conditions").click();
  await button(actions, "Remove").click();
  await expect(button(actions, "Done")).toBeDisabled();
  await button(actions, "Cancel").click();
  await button(asSoonAs(actions), "Add with same conditions").click();
  await expect(actions.getByText(/as soon as\s+these conditions become true, wherever this thing is/)).toBeVisible();
  await button(actions, "Cancel").click();
  await builder.save();

  const zip = await builder.saveZip(testInfo);
  await builder.edit("lamp");
  await expect(asSoonAs(await builder.openStatus("initial", "Consequences"))).toContainText(
    "turns in this status >= 2",
  );
  await expect(builder.saveButton()).toBeDisabled();
  await builder.close();

  const game = new GamePage(page);
  await game.open();
  await game.chooseStory(zip);
  await game.skipIntro();
  expect(await game.command("wait")).not.toContain("The lamp flickers.");
  expect(await game.command("wait")).toContain("The lamp flickers.");
  expect(await game.command("wait")).not.toContain("The lamp flickers.");
});

test("turns in this status: a verb loses this condition", async ({ builder }) => {
  await builder.edit("chest");
  const actions = await builder.openStatus("initial", "Consequences");
  await addTimed(actions);
  await field(actions, "Target").selectOption({ label: "this" });
  await button(actions, "Add condition on a variable").click();
  const condition = actions.getByRole("group", { name: "only if 1" });
  await field(condition, "Variable").selectOption({ label: "turns in this status" });
  await field(condition, "Value").fill("3");
  await field(actions, "Action").selectOption({ label: "push" });
  await expect(condition).toHaveCount(0);
  await button(actions, "Done").click();
  await builder.save();
});

test("a route: the author writes it, and the map follows the character in the game", async ({
  builder,
  context,
}, testInfo) => {
  const { page } = builder;
  await builder.edit("guard");
  const actions = await builder.openStatus("initial", "Consequences");
  const addStep = async (from, to) => {
    await addTimed(actions);
    await button(actions, "Add condition on a character").click();
    const condition = actions.getByRole("group", { name: "only if 1" });
    await expect(field(condition, "Location").locator("option")).toHaveText(["", "cellar", "start"]);
    await field(condition, "Character").selectOption({ label: "guard" });
    await field(condition, "Location").selectOption({ label: from });
    await field(actions, "Target").selectOption({ label: "this" });
    await expect(field(actions, "Text when it arrives")).toHaveCount(0);
    await field(actions, "Moves to").selectOption({ label: to });
  };
  await addStep("start", "cellar");
  await expect(field(actions, "Feedback")).toHaveCount(0);
  await field(actions, "Text when it leaves").fill("The guard goes down.");
  await button(actions, "Done").click();
  await addStep("cellar", "start");
  await field(actions, "Text when it arrives").fill("The guard is back.");
  await page.screenshot({ path: testInfo.outputPath("form.png") });
  await button(actions, "Done").click();
  await expect(group(actions)).toContainText("if guard is in start");
  await expect(group(actions)).toContainText("this: moves to cellar");
  await expect(group(actions)).toContainText("The guard is back.");
  await page.screenshot({ path: testInfo.outputPath("list.png") });
  await builder.save();

  await builder.edit("guard");
  await expect(group(await builder.openStatus("initial", "Consequences"))).toContainText("The guard is back.");
  await expect(builder.saveButton()).toBeDisabled();
  await builder.close();

  await builder.menu("Story", "Debug");
  const opening = context.waitForEvent("page");
  await button(page, "Start debugging").click();
  const game = new GamePage(await opening);
  await game.waitForPrompt();
  // the map has a button with the characters of a location, besides the main one
  const cellar = page
    .locator(".svelte-flow__node")
    .filter({ has: page.getByRole("button", { name: "cellar", exact: true }) });
  const characters = cellar.getByRole("button", { name: /characters/i });
  await expect(cellar).toBeVisible();
  await expect(characters).toHaveCount(0);
  expect(await game.command("wait")).toContain("The guard goes down.");
  await expect(characters).toHaveCount(1);
  expect(await game.command("wait")).toContain("The guard is back.");
  await expect(characters).toHaveCount(0);
});

test("a character wanders or follows: the author writes it, and a verb cannot have it", async ({
  builder,
  page,
}, testInfo) => {
  await builder.edit("guard");
  const actions = await builder.openStatus("initial", "Consequences");
  await addTimed(actions);
  const movements = field(actions, "Moves to").locator("option", { hasText: /^(Wanders|Follows)/ });
  // not the main character
  await field(actions, "Target").selectOption({ label: "character" });
  await field(actions, "character").selectOption({ label: "hero" });
  await expect(field(actions, "Moves to")).toBeVisible();
  await expect(movements).toHaveCount(0);
  await field(actions, "Target").selectOption({ label: "this" });
  await expect(movements).toHaveCount(2);
  await field(actions, "Moves to").selectOption({ label: "Wanders through the exits" });
  const within = actions.locator("select").and(field(actions, "Only in these locations"));
  await expect(within.locator("option")).toHaveText(["Anywhere", "cellar", "start"]);
  await within.selectOption({ label: "cellar" });
  await within.selectOption({ label: "start" });
  await button(actions, "Remove start").click();
  await field(actions, "Text when it leaves").fill("The guard slips away.");
  await page.screenshot({ path: testInfo.outputPath("form.png") });
  await button(actions, "Done").click();
  await expect(group(actions)).toContainText("this: wanders only in cellar");
  await page.screenshot({ path: testInfo.outputPath("list.png") });
  await builder.save();

  await builder.edit("guard");
  const again = await builder.openStatus("initial", "Consequences");
  await expect(group(again)).toContainText("this: wanders only in cellar");
  await expect(builder.saveButton()).toBeDisabled();

  // a verb cannot have it
  await button(group(again), "Edit").click();
  await expect(field(again, "Moves to")).toHaveValue("wander");
  await field(again, "Action").selectOption({ label: "push" });
  await expect(field(again, "Moves to")).toHaveValue("");
  await expect(field(again, "Only in these locations")).toHaveCount(0);
  await button(again, "Cancel").click();

  await button(group(again), "Edit").click();
  await field(again, "Moves to").selectOption({ label: "Follows the main character" });
  await button(again, "Remove cellar").click();
  await button(again, "Done").click();
  await expect(group(again)).toContainText("this: follows the main character");
  await expect(group(again)).not.toContainText("only in");
  await builder.save();
});
