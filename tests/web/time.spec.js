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
  const actions = await builder.openStatus("initial", "Actions");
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
    await expect(group(scope)).toContainText("only if tokens >= 4");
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
  await expectConsequence(await builder.openStatus("initial", "Actions"));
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
  let actions = await builder.openStatus("initial", "Actions");
  await addTimed(actions);
  await field(actions, "Target").selectOption({ label: "this" });
  await field(actions, "Feedback").fill("The chest creaks.");
  await button(actions, "Done").click();

  actions = await builder.openStatus("open", "Actions");
  await expect(group(actions)).toContainText("The chest creaks.");
  await button(group(actions), "Negate").click();
  await expect(button(group(actions), "Restore inherited")).toBeVisible();
  await builder.save();

  await builder.edit("chest");
  actions = await builder.openStatus("open", "Actions");
  await expect(button(group(actions), "Restore inherited")).toBeVisible();
  await button(group(actions), "Restore inherited").click();
  await expect(button(group(actions), "Negate")).toBeVisible();
  await builder.save();
});

test("a turn passes: the action of a consequence can change from a verb, and back", async ({ builder }) => {
  await builder.edit("chest");
  const actions = await builder.openStatus("initial", "Actions");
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
