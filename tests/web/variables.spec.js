// The variables: their form, the consequences which use them, and the values in the texts and in the debugger
import { test, expect, GamePage } from "./fixtures.js";

const field = (scope, name) => scope.getByLabel(name, { exact: true });
const button = (scope, name) => scope.getByRole("button", { name, exact: true });

test.beforeEach(async ({ builder }) => {
  await builder.start("test-consequences.zip");
  await builder.openFolders();
});

test("variables: one is created, renamed and deleted from the folders", async ({ builder, dialogs }) => {
  const { modal } = builder;
  await builder.add("variable");
  await expect(builder.saveButton()).toBeDisabled();
  for (const wrong of ["two words", "TOKENS"]) {
    await field(modal, "Unique name *").fill(wrong);
    await expect(modal.locator(".invalid-feedback")).toBeVisible();
    await expect(builder.saveButton()).toBeDisabled();
  }
  await field(modal, "Unique name *").fill("points");
  await field(modal, "Initial value").fill("1.5");
  await expect(builder.saveButton()).toBeDisabled();
  await field(modal, "Initial value").fill("-3");
  await builder.saveButton("Save and continue").click();
  await expect(builder.saveButton("Save and continue")).toBeDisabled();
  await field(modal, "Builder notes").fill("Only a test.");
  await builder.save();
  await builder.edit("points", "variable");
  await expect(field(modal, "Initial value")).toHaveValue("-3");
  await expect(field(modal, "Builder notes")).toHaveValue("Only a test.");
  dialogs.expect(/delete the variable "points"/);
  await button(modal, "Delete").click();
  await expect(modal).toBeHidden();
  await expect(builder.entity("points", "variable")).toHaveCount(0);

  // the texts follow the name
  await builder.edit("tokens", "variable");
  await field(modal, "Unique name *").fill("coins");
  await builder.save();
  await builder.edit("bell");
  const actions = await builder.openStatus("initial", "Consequences");
  await expect(actions.getByText("otherwise It costs 10 tokens, and you have {coins}.")).toBeVisible();
  await expect(actions.getByText("if coins >= 10")).toBeVisible();
  await builder.close();

  await builder.edit("coins", "variable");
  dialogs.expect(/delete the variable "coins"/);
  dialogs.expect(/used by a consequence of/);
  await button(modal, "Delete").click();
  await expect(builder.saveButton()).toBeVisible();
  await builder.close();
  await expect(builder.entity("coins", "variable")).toHaveCount(1);
});

test("variables: one is created from a consequence, and the game uses it", async ({ builder, page }, testInfo) => {
  await builder.edit("chest");
  const actions = await builder.openStatus("initial", "Consequences");
  await button(actions, "Add Consequence").last().click();
  await field(actions, "Action").selectOption({ label: "push" });
  await field(actions, "Target").selectOption({ label: "variable" });
  await expect(field(actions, "New status")).toHaveCount(0);
  await expect(field(actions, "Otherwise, answer")).toHaveCount(0);
  await field(actions, "Variable").selectOption({ label: "tokens" });
  await field(actions, "Value").fill("1");
  const done = button(actions, "Done");
  await expect(done).toBeEnabled();

  await button(actions, "Add condition on a variable").click();
  const condition = actions.getByRole("group", { name: "only if 1" });
  await expect(done).toBeDisabled();
  await field(condition, "Variable").selectOption({ label: "New variable…" });
  await field(condition, "New variable").fill("tokens");
  await field(condition, "New variable").press("Enter");
  await expect(condition.getByText("A variable with this name already exists")).toBeVisible();
  await field(condition, "Variable").selectOption({ label: 'Rename "tokens"…' });
  await field(condition, "New variable").fill("pushes");
  await field(condition, "New variable").press("Enter");
  await field(condition, "Operation").selectOption({ label: "< less than" });
  await expect(done).toBeDisabled();
  await field(condition, "Value").fill("1");
  await expect(done).toBeEnabled();
  await field(actions, "Otherwise, answer").fill("Enough: {pushes}.");

  await field(actions, "Variable").last().selectOption({ label: "pushes" });
  await field(actions, "Feedback").fill("Pushed.");
  await done.click();
  await expect(actions.getByText("variable pushes: add 1")).toBeVisible();
  await expect(actions.getByText("if pushes < 1")).toBeVisible();

  // another consequence of the same action, without the conditions or with them
  await button(actions, "Add Consequence to push this").click();
  await expect(actions.getByText("push this", { exact: true })).toBeVisible();
  await expect(field(actions, "Action")).toHaveCount(0);
  await expect(actions.getByText("pushes < 1")).toHaveCount(0);
  await expect(button(actions, "Add condition on a variable")).toBeVisible();
  await button(actions, "Cancel").click();
  await button(actions, "Add with same conditions").click();
  await expect(actions.getByText("push this", { exact: true })).toBeVisible();
  await expect(actions.getByText("pushes < 1")).toBeVisible();
  for (const name of ["Action", "Otherwise, answer"]) await expect(field(actions, name)).toHaveCount(0);
  await expect(button(actions, "Add condition on a variable")).toHaveCount(0);
  await field(actions, "Target").selectOption({ label: "variable" });
  await field(actions, "Variable").last().selectOption({ label: "tokens" });
  await field(actions, "Operation").last().selectOption({ label: "set to" });
  await field(actions, "Value").last().fill("7");
  await done.click();
  await expect(actions.getByText("variable tokens: set to 7")).toBeVisible();
  // they are together, under the same conditions
  await expect(actions.getByText("if pushes < 1")).toHaveCount(1);
  await expect(button(actions, "Add with same conditions")).toHaveCount(1);
  await builder.save();
  await expect(builder.entity("pushes", "variable")).toHaveCount(1);

  await builder.edit("pushes", "variable");
  const users = builder.modal.getByRole("group", { name: "Used by the things" });
  await users.getByRole("button", { name: "chest" }).click();

  // the conditions can be edited and removed, and two make a range
  const again = await builder.openStatus("initial", "Consequences");
  for (const text of ["variable pushes: add 1", "variable tokens: set to 7"]) {
    await button(again.locator(".list-group-item").filter({ hasText: text }), "Edit").click();
    await field(again.getByRole("group", { name: "only if 1" }), "Value").fill("2");
    await button(again, "Add condition on a variable").click();
    const second = again.getByRole("group", { name: "only if 2" });
    await expect(field(second, "Variable").locator("option:checked")).toHaveText("pushes");
    await field(second, "Value").fill("0");
    await button(again, "Add condition on a variable").click();
    await button(again.getByRole("group", { name: "only if 3" }), "Remove").click();
    await button(again, "Done").click();
    await expect(again.getByText("if pushes < 1")).toHaveCount(text.includes("tokens") ? 0 : 1);
  }
  await expect(again.getByText("if pushes < 2 and pushes >= 0")).toHaveCount(1);

  // the conditions of both are changed together
  const first = field(again.getByRole("group", { name: "only if 1" }), "Value");
  await button(again, "Edit conditions").click();
  await expect(again.getByText("variable pushes: add 1")).toBeVisible();
  await expect(again.getByText("variable tokens: set to 7")).toBeVisible();
  await first.fill("");
  await expect(button(again, "Done")).toBeDisabled();
  await expect(builder.saveButton()).toBeDisabled();
  await button(again, "Cancel").click();
  await expect(again.getByText("if pushes < 2 and pushes >= 0")).toHaveCount(1);

  await button(again, "Edit conditions").click();
  for (let i = 0; i < 2; i++) await button(again, "Remove").first().click();
  await button(again, "Add condition on a variable").click();
  await field(again, "Variable").selectOption({ label: "pushes" });
  await field(again, "Operation").selectOption({ label: "< less than" });
  await first.fill("3");
  await button(again, "Done").click();
  await expect(again.getByText("if pushes < 3")).toHaveCount(1);
  await expect(button(again, "Edit conditions")).toHaveCount(1);
  await expect(again.getByText("otherwise Enough: {pushes}.")).toBeVisible();
  await builder.save();

  const file = await builder.saveZip(testInfo);
  const game = new GamePage(page);
  await game.open();
  await game.chooseStory(file);
  await game.skipIntro();
  expect(await game.command("push chest")).toContain("Pushed.");
  expect(await game.command("push chest")).toContain("Pushed.");
  expect(await game.command("push chest")).toContain("Pushed.");
  expect(await game.command("push chest")).toBe("Enough: 3.");
});

test("variables: those in the list of the consequences open their forms, also while debugging", async ({ builder, context }, testInfo) => {
  const { page, modal } = builder;
  await builder.edit("chest");
  let actions = await builder.openStatus("initial", "Consequences");
  await button(actions, "Add Consequence").last().click();
  await field(actions, "Action").selectOption({ label: "push" });
  await field(actions, "Target").selectOption({ label: "variable" });
  await field(actions, "Variable").selectOption({ label: "New variable…" });
  await field(actions, "New variable").fill("pushes");
  await field(actions, "New variable").press("Enter");
  await field(actions, "Value").fill("1");
  await button(actions, "Add condition on a variable").click();
  const condition = actions.getByRole("group", { name: "only if 1" });
  await field(condition, "Variable").selectOption("turns");
  await field(condition, "Operation").selectOption(">=");
  await field(condition, "Value").fill("1");
  await button(actions, "Done").click();
  // a variable which is not saved yet has no form
  await expect(actions.getByText("variable pushes: add 1")).toBeVisible();
  await expect(button(actions, "pushes")).toHaveCount(0);
  await expect(button(actions, "turns")).toBeVisible();
  await builder.save();

  await builder.edit("chest");
  actions = await builder.openStatus("initial", "Consequences");
  await expect(actions.getByText("if turns >= 1")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("links.png") });
  // in an open form they are only names
  await button(actions, "Edit conditions").last().click();
  await expect(actions.getByText("variable pushes: add 1")).toBeVisible();
  await expect(button(actions, "pushes")).toHaveCount(0);
  await button(actions, "Cancel").click();
  await button(actions, "pushes").click();
  await expect(field(modal, "Unique name *")).toHaveValue("pushes");
  await modal.getByRole("button", { name: "chest" }).click();
  actions = await builder.openStatus("initial", "Consequences");
  await button(actions, "turns").click();
  await expect(modal.locator(".offcanvas-title").first()).toHaveText("turns");
  await builder.close();

  await builder.menu("Story", "Debug");
  const opening = context.waitForEvent("page");
  await button(page, "Start debugging").click();
  await new GamePage(await opening).waitForPrompt();
  await builder.openFolders();
  await builder.edit("chest");
  actions = await builder.openStatus("initial", "Consequences");
  for (const name of ["Edit", "Delete", "Edit conditions", "Add Consequence"]) {
    await expect(button(actions, name).last()).toBeDisabled();
  }
  await button(actions, "pushes").click();
  await expect(field(modal, "Value in the game")).toHaveValue("0");
});

test("consequences: the entities in the list open their forms, and the inventories those of their owners", async ({ builder }, testInfo) => {
  const { page, modal } = builder;
  const open = async () => {
    await builder.edit("chest");
    return builder.openStatus("initial", "Consequences");
  };
  let actions = await open();
  await button(actions, "Add Consequence").last().click();
  await field(actions, "Action").selectOption({ label: "push" });
  await field(actions, "Target").selectOption({ label: "thing" });
  await field(actions, "thing").selectOption({ label: "key" });
  await field(actions, "if in status").selectOption({ label: "Any status" });
  await field(actions, "Moves to").selectOption({ label: "chest contents" });
  await field(actions, "Transition").selectOption({ label: "transition" });
  for (const [index, place] of ["hero inventory", "start"].entries()) {
    await button(actions, "Add condition on a thing").click();
    const condition = actions.getByRole("group", { name: `only if ${index + 1}` });
    await field(condition, "Thing").selectOption({ label: "key" });
    await field(condition, "Check").selectOption("not-in");
    await field(condition, "Location").selectOption({ label: place });
  }
  await button(actions, "Done").click();
  await builder.save();

  actions = await open();
  const pushed = actions.locator(".list-group").filter({ hasText: "push this" });
  await expect(pushed.getByText("if key is not in hero inventory and key is not in start")).toBeVisible();
  await expect(pushed.getByText("key (any status): moves to chest contents")).toBeVisible();
  for (const name of ["hero inventory", "chest contents"]) await expect(button(pushed, name)).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("entities.png") });
  // this thing is already open
  await button(pushed, "chest").click();
  await expect(pushed).toBeVisible();

  for (const [name, type] of [["hero", "character"], ["start", "location"], ["key", "thing"], ["transition", "text group"]]) {
    await button(pushed, name).last().click();
    await expect(modal.locator(".offcanvas-title").first()).toHaveText(name);
    await expect(modal.locator(".offcanvas-title").last()).toHaveText(type);
    await builder.close();
    await open();
  }
  // the supplement of an action
  await button(actions.locator(".list-group").filter({ hasText: "unlock this with key (initial)" }), "key").click();
  await expect(modal.locator(".offcanvas-title").first()).toHaveText("key");
});

test("conditions: a consequence depends on where a thing is", async ({ builder, page, dialogs }, testInfo) => {
  await builder.edit("key");
  await field(builder.modal, "Takeable").check();
  await builder.save();

  await builder.edit("chest");
  const actions = await builder.openStatus("initial", "Consequences");
  await button(actions, "Add Consequence").last().click();
  await field(actions, "Action").selectOption({ label: "push" });
  await field(actions, "Target").selectOption({ label: "this" });
  await field(actions, "Feedback").fill("Pushed.");
  const done = button(actions, "Done");
  await expect(done).toBeEnabled();

  await button(actions, "Add condition on a thing").click();
  const condition = actions.getByRole("group", { name: "only if 1" });
  const place = field(condition, "Location");
  await expect(done).toBeDisabled();
  await field(condition, "Thing").selectOption({ label: "key" });
  await expect(done).toBeDisabled();
  await place.selectOption({ label: "chest contents" });
  await expect(done).toBeEnabled();
  // the chest cannot be inside itself
  await field(condition, "Thing").selectOption({ label: "chest" });
  await expect(place).toHaveValue("");
  await expect(place.locator("option", { hasText: "chest contents" })).toHaveCount(0);
  await field(condition, "Thing").selectOption({ label: "key" });
  await place.selectOption({ label: "hero inventory" });
  await field(actions, "Otherwise, answer").fill("Take the key first.");
  await page.screenshot({ path: testInfo.outputPath("condition.png") });
  await done.click();
  await expect(actions.getByText("if key is in hero inventory")).toBeVisible();
  await builder.save();

  await builder.edit("key");
  dialogs.expect(/delete the thing "key"/);
  dialogs.expect(/"key" is used by a consequence of "chest"/);
  await button(builder.modal, "Delete").click();
  await expect(builder.saveButton()).toBeVisible();
  await builder.close();
  await expect(builder.entity("key", "thing")).toHaveCount(1);

  const file = await builder.saveZip(testInfo);
  const game = new GamePage(page);
  await game.open();
  await game.chooseStory(file);
  await game.skipIntro();
  expect(await game.command("push chest")).toBe("Take the key first.");
  await game.command("take key");
  expect(await game.command("push chest")).toContain("Pushed.");
});

test("variables: the debugger shows the values of the game", async ({ builder, context }) => {
  const { page, modal } = builder;
  await builder.menu("Story", "Debug");
  const opening = context.waitForEvent("page");
  await button(page, "Start debugging").click();
  const game = new GamePage(await opening);
  await game.waitForPrompt();

  const tokens = page.getByRole("list", { name: "Variables" }).getByRole("listitem").filter({ hasText: "tokens" });
  await expect(tokens).toHaveText(/^tokens\s*5$/);
  const value = tokens.locator("strong");
  await expect(value).not.toHaveClass(/text-warning/);
  expect(await game.command("buy bell")).toBe("It costs 10 tokens, and you have 5.");
  await game.command("wipe lamp");
  await expect(tokens).toHaveText(/^tokens\s*10$/);
  await expect(value).toHaveClass(/text-warning/);

  await builder.openFolders();
  await builder.edit("tokens", "variable");
  await expect(field(modal, "Value in the game")).toHaveValue("10");
  await expect(field(modal, "Value in the game")).toBeDisabled();
  await expect(modal.getByText("Initial value: 5")).toBeVisible();
  await game.command("buy bell");
  await expect(field(modal, "Value in the game")).toHaveValue("0");
  await page.screenshot({ path: test.info().outputPath("debugger.png") });

  await page.locator(".debug-controls").getByRole("button", { name: "Exit", exact: true }).click();
  await button(page.getByRole("dialog", { name: "Save the script?" }), "Don't save").click();
  await expect(field(modal, "Initial value")).toHaveValue("5");
  await expect(tokens).toHaveCount(0);
  await builder.close();
  await builder.expectNoChanges();
});

test("status line: the author writes it, and the game shows it", async ({ builder, page }, testInfo) => {
  const { storyForm, modal } = builder;
  const preview = storyForm.getByRole("group", { name: "Preview of the status line" });
  const left = field(storyForm, "Status line, left");
  const right = field(storyForm, "Status line, right");
  await builder.openStoryForm();
  await expect(preview).toHaveCount(0);

  // the variable is written at the cursor
  await left.fill("Tokens:  of 10");
  await left.evaluate((input) => input.setSelectionRange(8, 8));
  await field(storyForm, "Insert variable").selectOption("tokens");
  await expect(left).toBeFocused();
  await expect(left).toHaveValue("Tokens: {tokens} of 10");
  await field(storyForm, "Status line, center").fill("<b>Chapter 1</b>");
  await right.fill("Lives: ");
  await field(storyForm, "Insert variable").selectOption("tokens");
  await expect(right).toHaveValue("Lives: {tokens}");
  await right.fill("Lives: {lives}");
  await expect(preview.locator("span")).toHaveText(["Tokens: 5 of 10", "<b>Chapter 1</b>", "Lives: {lives}"]);
  await expect(storyForm.getByText("No variable has this name: {lives}")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("panel.png") });
  await builder.saveStoryForm();

  await builder.reload(testInfo);
  await builder.openFolders();
  await builder.edit("tokens", "variable");
  await expect(modal.getByText("Used by the status line of the story")).toBeVisible();
  await field(modal, "Unique name *").fill("coins");
  await builder.save();
  await expect(left).toHaveValue("Tokens: {coins} of 10");
  await expect(right).toHaveValue("Lives: {lives}");

  const file = await builder.saveZip(testInfo);
  const game = new GamePage(page);
  await game.open();
  await game.chooseStory(file);
  await game.skipIntro();
  const line = page.getByRole("status", { name: "Status line" });
  await expect(line.locator("span")).toHaveText(["Tokens: 5 of 10", "<b>Chapter 1</b>", "Lives: {lives}"]);
  await game.command("wipe lamp");
  await expect(line.locator("span").first()).toHaveText("Tokens: 10 of 10");
  // the frame has the same height
  const heights = await page.evaluate(() =>
    ["terminal", "terminal-status-line", "terminal-history", "terminal-prompt"].map((id) => document.getElementById(id).clientHeight)
  );
  expect(heights[1] + heights[2] + heights[3]).toBe(heights[0]);
  await page.screenshot({ path: testInfo.outputPath("game.png") });
});

test("status line: there is none in a story without its texts", async ({ game }) => {
  await game.start("test-consequences.zip");
  await expect(game.page.locator("#terminal-status-line")).toBeHidden();
});

test("automatic variables: they are in the conditions, in the status line and in the debugger", async ({ builder, page, context }, testInfo) => {
  const { storyForm, modal } = builder;
  await builder.add("variable");
  await field(modal, "Unique name *").fill("Turns");
  await expect(modal.getByText("This is an automatic variable")).toBeVisible();
  await expect(builder.saveButton()).toBeDisabled();
  await field(modal, "Unique name *").fill("lives");
  await builder.save();
  await builder.edit("score", "variable");
  await expect(modal.getByText("The command score of the player")).toBeVisible();
  await field(modal, "Initial value").fill("5");
  await builder.save();

  await builder.edit("chest");
  const actions = await builder.openStatus("initial", "Consequences");
  await button(actions, "Add Consequence").last().click();
  await field(actions, "Action").selectOption({ label: "push" });
  await field(actions, "Target").selectOption({ label: "variable" });
  // they cannot be changed
  await expect(field(actions, "Variable").locator("optgroup")).toHaveCount(0);
  await field(actions, "Target").selectOption({ label: "this" });
  await field(actions, "Feedback").fill("Pushed.");
  const done = button(actions, "Done");

  await button(actions, "Add condition on a variable").click();
  const first = actions.getByRole("group", { name: "only if 1" });
  await field(first, "Variable").selectOption("location");
  await expect(done).toBeDisabled();
  await expect(field(first, "Location").locator("option", { hasText: "inventory" })).toHaveCount(0);
  await expect(field(first, "Location").locator("option", { hasText: "contents" })).toHaveCount(0);
  const place = "start"; // where the hero is
  await field(first, "Location").selectOption({ label: place });
  await expect(done).toBeEnabled();
  // the location is lost with the type, and the number too
  await field(first, "Variable").selectOption("turns");
  await expect(done).toBeDisabled();
  await field(first, "Value").fill("3");
  await field(first, "Variable").selectOption({ label: "tokens" });
  await expect(field(first, "Value")).toHaveValue("3");
  await field(first, "Variable").selectOption("location");
  await expect(done).toBeDisabled();
  await field(first, "Operation").selectOption("!=");
  await field(first, "Location").selectOption({ label: place });
  await field(first, "Operation").selectOption("=");

  await button(actions, "Add condition on a variable").click();
  const second = actions.getByRole("group", { name: "only if 2" });
  await field(second, "Variable").selectOption("turns");
  await field(second, "Operation").selectOption(">=");
  await field(second, "Value").fill("1");
  await field(actions, "Otherwise, answer").fill("Too early: {turns}.");
  await page.screenshot({ path: testInfo.outputPath("automatic.png") });
  await done.click();
  await expect(actions.getByText(`if location = ${place} and turns >= 1`)).toBeVisible();
  await builder.save();

  await builder.openStoryForm();
  await field(storyForm, "Status line, left").fill("Turns: ");
  await field(storyForm, "Insert variable").selectOption("turns");
  await expect(storyForm.getByRole("group", { name: "Preview of the status line" }).locator("span").first()).toHaveText("Turns: 0");
  await builder.saveStoryForm();

  await builder.menu("Story", "Debug");
  const opening = context.waitForEvent("page");
  await button(page, "Start debugging").click();
  const game = new GamePage(await opening);
  await game.waitForPrompt();
  const list = page.getByRole("list", { name: "Variables" }).getByRole("listitem");
  await expect(list.filter({ hasText: "turns" })).toHaveText(/^turns\s*0$/);
  await expect(list.filter({ hasText: "location" })).toHaveText(new RegExp(`^location\\s*${place}$`));
  expect(await game.command("push chest")).toBe("Too early: 0.");
  await game.command("wipe lamp");
  await expect(list.filter({ hasText: "turns" })).toHaveText(/^turns\s*1$/);
  await expect(game.page.getByRole("status", { name: "Status line" }).locator("span").first()).toHaveText("Turns: 1");
  await page.screenshot({ path: testInfo.outputPath("automatic-debugger.png") });
  expect(await game.command("push chest")).toContain("Pushed.");
  expect(await game.command("score")).toContain("Your score is 5, in 2 turns.");
});

test("random numbers: they are in the conditions and in the values, and the chance is in the debugger", async ({ builder, page, context }, testInfo) => {
  await builder.edit("chest");
  const actions = await builder.openStatus("initial", "Consequences");
  await button(actions, "Add Consequence").last().click();
  await field(actions, "Action").selectOption({ label: "push" });
  await field(actions, "Target").selectOption({ label: "variable" });
  await field(actions, "Variable").selectOption({ label: "tokens" });
  await field(actions, "Operation").selectOption({ label: "set to" });
  const done = button(actions, "Done");
  for (const wrong of ["1.5", "random(6, 1)", "money"]) {
    await field(actions, "Value").fill(wrong);
    await expect(field(actions, "Value")).toHaveClass(/is-invalid/);
    await expect(done).toBeDisabled();
  }
  await field(actions, "Value").fill("random(71,72)");
  await expect(done).toBeEnabled();

  await button(actions, "Add condition on a variable").click();
  const first = actions.getByRole("group", { name: "only if 1" });
  await field(first, "Variable").selectOption({ label: "random number" });
  await expect(field(first, "Random number")).toHaveValue("random(1, 6)");
  await expect(actions.getByText("Each consequence has its own random number")).toBeVisible();
  await field(first, "Random number").fill("random(0)");
  await field(first, "Value").fill("3");
  await expect(done).toBeDisabled();
  await field(first, "Random number").fill("random(3)");
  await field(first, "Operation").selectOption("<=");
  await expect(done).toBeEnabled();
  await button(actions, "Add condition on a variable").click();
  const second = actions.getByRole("group", { name: "only if 2" });
  await field(second, "Variable").selectOption("chance");
  await field(second, "Operation").selectOption("<=");
  await field(second, "Value").fill("60");
  await field(actions, "Feedback").fill("Chance {chance}, dice {random(6)}.");
  await page.screenshot({ path: testInfo.outputPath("random.png") });
  await done.click();
  await expect(actions.getByText("variable tokens: set to random(71, 72)")).toBeVisible();
  await expect(actions.getByText("if random(1, 3) <= 3 and chance <= 60")).toBeVisible();
  await builder.save();

  await builder.menu("Story", "Debug");
  const opening = context.waitForEvent("page");
  await button(page, "Start debugging").click();
  const game = new GamePage(await opening);
  await game.waitForPrompt();
  const answer = await game.command("push chest");
  const [, chance] = answer.match(/Chance (\d+), dice [1-6]\./);
  const list = page.getByRole("list", { name: "Variables" }).getByRole("listitem");
  await expect(list.filter({ hasText: "chance" })).toHaveText(new RegExp(`^chance\\s*${chance}$`));
  await expect(list.filter({ hasText: "tokens" })).toHaveText(/7[12]/);
});

test("words: the author writes them for the values, and the game shows them", async ({ builder, page }, testInfo) => {
  const { storyForm, modal } = builder;
  const row = (index) => modal.getByRole("group", { name: `Words ${index}`, exact: true });
  const fill = async (index, from, to, text) => {
    await field(row(index), "From").fill(from);
    await field(row(index), "To").fill(to);
    await field(row(index), "Words").fill(text);
  };
  await builder.edit("tokens", "variable");
  await builder.openSection("Words for the values");
  await button(modal, "Add words").click();
  await expect(builder.saveButton()).toBeDisabled();
  await fill(1, "0", "5", "a few");
  await button(modal, "Add words").click();
  await expect(field(row(2), "From")).toHaveValue("6");
  await fill(2, "5", "", "many");
  await expect(modal.getByText("Two ranges overlap: 0 to 5, and from 5")).toBeVisible();
  await expect(builder.saveButton()).toBeDisabled();
  await field(row(2), "From").fill("-");
  await expect(modal.getByText("The ends of a range must be whole numbers, or empty")).toBeVisible();
  await field(row(2), "From").fill("8");
  await expect(modal.getByText("No words for 6 to 7: the number is shown")).toBeVisible();
  await expect(modal.getByText("{tokens:word}")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("form.png") });
  await builder.save();

  await builder.edit("tokens", "variable");
  await builder.openSection("Words for the values");
  await expect(field(row(1), "Words")).toHaveValue("a few");
  await expect(field(row(2), "From")).toHaveValue("8");
  await expect(field(row(2), "To")).toHaveValue("");
  await button(modal, "Add words").click();
  await button(row(3), "Remove").click();
  await expect(row(3)).toHaveCount(0);
  await expect(builder.saveButton()).toBeDisabled();
  await builder.close();

  await builder.openStoryForm();
  await field(storyForm, "Status line, left").fill("Tokens: ");
  await field(storyForm, "Insert variable").selectOption("tokens:word");
  await expect(field(storyForm, "Status line, left")).toHaveValue("Tokens: {tokens:word}");
  await expect(storyForm.getByRole("group", { name: "Preview of the status line" })).toContainText("Tokens: a few");
  await builder.saveStoryForm();
  await expect(builder.saveZipButton).toBeVisible();

  const file = await builder.saveZip(testInfo);
  const game = new GamePage(page);
  await game.open();
  await game.chooseStory(file);
  await game.skipIntro();
  const line = page.getByRole("status", { name: "Status line" });
  await expect(line).toContainText("Tokens: a few");
  await game.command("wipe lamp");
  await expect(line).toContainText("Tokens: many");
});

test("variables: those of the score cannot be renamed or deleted", async ({ builder }) => {
  const { modal } = builder;
  for (const name of ["score", "max_score"]) {
    await builder.edit(name, "variable");
    await expect(field(modal, "Unique name *")).toBeDisabled();
    await expect(button(modal, "Delete")).toHaveCount(0);
    await field(modal, "Initial value").fill("10");
    await field(modal, "Builder notes").fill("Mine.");
    await builder.save();
    await builder.edit(name, "variable");
    await expect(field(modal, "Initial value")).toHaveValue("10");
    await builder.close();
  }
  await builder.edit("tokens", "variable");
  await expect(button(modal, "Delete")).toBeVisible();
  await builder.close();
});

test("automatic variables: they are in the folders, and the numbers can have words", async ({ builder, page }, testInfo) => {
  const { storyForm, modal } = builder;
  await expect(builder.entity("chance", "automatic-variable")).toBeVisible();
  await builder.edit("location", "automatic-variable");
  await expect(modal.getByText("The name of the place where the main character is.")).toBeVisible();
  await expect(button(modal, "Add words")).toHaveCount(0);
  await builder.close();

  await builder.edit("turns", "automatic-variable");
  await expect(button(modal, "Delete")).toHaveCount(0);
  await expect(builder.saveButton()).toBeDisabled();
  for (const [index, to, text] of [
    [1, "0", "morning"],
    [2, "", "evening"],
  ]) {
    await button(modal, "Add words").click();
    const row = modal.getByRole("group", { name: `Words ${index}`, exact: true });
    await field(row, "To").fill(to);
    await field(row, "Words").fill(text);
  }
  await page.screenshot({ path: testInfo.outputPath("form.png") });
  await builder.save();
  await page.screenshot({ path: testInfo.outputPath("folders.png") });

  const search = builder.folders.getByRole("searchbox");
  await search.fill("evening");
  await expect(builder.entity("turns", "automatic-variable")).toBeVisible();
  await expect(builder.entity("chance", "automatic-variable")).toHaveCount(0);
  await search.fill("");

  await builder.openStoryForm();
  await field(storyForm, "Insert variable").selectOption("turns:word");
  await expect(storyForm.getByRole("group", { name: "Preview of the status line" })).toContainText("morning");
  await builder.saveStoryForm();
  await builder.edit("turns", "automatic-variable");
  await expect(modal.getByText("Used by the status line of the story")).toBeVisible();
  await builder.close();

  const file = await builder.saveZip(testInfo);
  const game = new GamePage(page);
  await game.open();
  await game.chooseStory(file);
  await game.skipIntro();
  const line = page.getByRole("status", { name: "Status line" });
  await expect(line).toContainText("morning");
  await game.command("wipe lamp");
  await expect(line).toContainText("evening");
});

test("chance maximum: the author changes it in the form of the variable", async ({ builder, page }, testInfo) => {
  const { modal } = builder;
  const max = field(modal, "Maximum");
  await builder.edit("turns", "automatic-variable");
  await expect(max).toHaveCount(0);
  await builder.close();

  await builder.edit("chance", "automatic-variable");
  await expect(max).toHaveValue("60");
  await expect(builder.saveButton()).toBeDisabled();
  for (const wrong of ["", "1", "2.5", "many"]) {
    await max.fill(wrong);
    await expect(modal.getByText("A whole number is required, at least 2")).toBeVisible();
    await expect(builder.saveButton()).toBeDisabled();
  }
  await max.fill("100");
  await page.screenshot({ path: testInfo.outputPath("form.png") });
  await builder.save();

  await builder.edit("chance", "automatic-variable");
  await expect(max).toHaveValue("100");
  await expect(modal.getByText("A random number from 1 to 100, new for each command.")).toBeVisible();
  await builder.close();
});

test("inventory text: the author writes it, and the inventory lists it", async ({ builder, page }, testInfo) => {
  const { modal } = builder;
  const text = field(modal, "Text in the inventory");
  const hide = field(modal, "Hide when the value is 0");
  await builder.edit("tokens", "variable");
  await builder.openSection("Inventory");
  await expect(hide).toHaveCount(0);
  await text.fill("{tokns} brass tokens");
  await expect(modal.getByText("No variable has this name: {tokns}")).toBeVisible();
  // the old name is right too, because saving changes it
  await field(modal, "Unique name *").fill("coins");
  await text.fill("{tokens} brass tokens, {coins}");
  await expect(modal.getByText("No variable has this name")).toHaveCount(0);
  await hide.check();
  await text.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("form.png") });
  await builder.save();

  const search = builder.folders.getByRole("searchbox");
  await search.fill("brass tokens");
  await expect(builder.entity("coins", "variable")).toBeVisible();
  await search.fill("");

  await builder.edit("coins", "variable");
  await builder.openSection("Inventory");
  await expect(text).toHaveValue("{coins} brass tokens, {coins}");
  await expect(hide).toBeChecked();
  await expect(builder.saveButton()).toBeDisabled();
  await text.fill("{coins} brass tokens");
  await field(modal, "Initial value").fill("7");
  await builder.save();

  const file = await builder.saveZip(testInfo);
  const game = new GamePage(page);
  await game.open();
  await game.chooseStory(file);
  await game.skipIntro();
  await game.command("inventory");
  await expect(page.getByText("7 brass tokens.")).toBeVisible();
});

test("variables: one can be taken, and a character has a consequence when it receives it", async ({ builder, page }, testInfo) => {
  const { modal } = builder;
  await builder.edit("tokens", "variable");
  await builder.openSection("Inventory");
  await field(modal, "The player can take and drop it").check();
  await expect(builder.saveButton()).toBeDisabled();
  await field(modal, "What the player types, e.g. coins").fill("tokens");
  await field(modal, "For only one, e.g. coin").fill("token");
  await expect(modal.getByText("The text is required")).toBeVisible();
  await field(modal, "Text in the inventory").fill("{tokens} brass tokens");
  await field(modal, "Text for only one, e.g. a gold coin").fill("a brass token");
  await button(modal, "Add amount in a location").click();
  await expect(builder.saveButton()).toBeDisabled();
  await field(modal, "Location").selectOption({ label: "start" });
  await field(modal, "Amount").fill("8");
  await builder.save();

  await builder.edit("goblin", "character");
  const actions = await builder.openStatus("initial", "Consequences");
  await button(actions, "Add Consequence").last().click();
  await field(actions, "Action").selectOption("receive");
  await expect(field(actions, "Given variable").locator("option:checked")).toHaveText("tokens");
  await button(actions, "Add condition on the amount").click();
  const condition = actions.getByRole("group", { name: "only if 1" });
  await expect(field(condition, "Variable").locator("option:checked")).toHaveText("amount received");
  await field(condition, "Value").fill("5");
  await field(actions, "Otherwise, answer").fill("Not enough!");
  await field(actions, "Target").selectOption({ label: "variable" });
  await field(actions, "Variable").last().selectOption({ label: "tokens" });
  await field(actions, "Value").last().fill("2");
  await field(actions, "Where").selectOption({ label: "start" });
  await field(actions, "Feedback").fill("The goblin grins.");
  await button(actions, "Done").click();
  const expectConsequence = async (scope) => {
    await expect(scope.getByText("give tokens to this")).toBeVisible();
    await expect(scope.getByText("if amount received >= 5")).toBeVisible();
    await expect(scope.getByText("variable tokens in start: add 2")).toBeVisible();
  };
  await expectConsequence(actions);
  await builder.save();

  const zip = await builder.saveZip(testInfo);
  await builder.edit("goblin", "character");
  await expectConsequence(await builder.openStatus("initial", "Consequences"));
  await builder.close();

  const game = new GamePage(page);
  await game.open();
  await game.chooseStory(zip);
  await game.skipIntro();
  expect(await game.command("take 6 tokens")).toContain("You take 6 brass tokens.");
  expect(await game.command("give 2 tokens to goblin")).toBe("Not enough!");
  expect(await game.command("give tokens to goblin")).toContain("How many?");
  expect(await game.command("5")).toContain("The goblin grins.");
  expect(await game.command("look")).toContain("4 brass tokens");
});

test("variables: while debugging, the form shows the amounts of the game", async ({ builder, context }) => {
  const { page, modal } = builder;
  await builder.edit("tokens", "variable");
  await builder.openSection("Inventory");
  await field(modal, "The player can take and drop it").check();
  await field(modal, "What the player types, e.g. coins").fill("tokens");
  await field(modal, "Text in the inventory").fill("{tokens} brass tokens");
  await builder.save();
  await builder.menu("Story", "Debug");
  const opening = context.waitForEvent("page");
  await button(page, "Start debugging").click();
  const game = new GamePage(await opening);
  await game.waitForPrompt();
  expect(await game.command("drop 2 tokens")).toContain("You drop 2 brass tokens.");
  await builder.openFolders();
  await builder.edit("tokens", "variable");
  await builder.openSection("Inventory");
  await expect(field(modal, "Value in the game")).toHaveValue("3");
  await expect(field(modal, "Location").locator("option:checked")).toHaveText("start");
  await expect(field(modal, "Amount")).toHaveValue("2");
  await expect(field(modal, "Amount")).toBeDisabled();
});

test("change texts: the author writes them, and the game prints them", async ({ builder, page }, testInfo) => {
  const { modal } = builder;
  const increase = field(modal, "Text when it increases");
  const decrease = field(modal, "Text when it decreases");
  await builder.edit("tokens", "variable");
  await builder.openSection("Texts when it changes");
  await decrease.fill("You lose {tokns:change} tokens.");
  await expect(modal.getByText("No variable has this name: {tokns}")).toBeVisible();
  await decrease.fill("You lose {tokens:change} tokens.");
  await expect(modal.getByText("No variable has this name")).toHaveCount(0);
  await increase.fill("You win {tokens:change} tokens.");
  await increase.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("form.png") });
  await builder.save();

  const search = builder.folders.getByRole("searchbox");
  await search.fill("you win");
  await expect(builder.entity("tokens", "variable")).toBeVisible();
  await search.fill("");
  await builder.edit("tokens", "variable");
  await builder.openSection("Texts when it changes");
  await expect(increase).toHaveValue("You win {tokens:change} tokens.");
  await expect(decrease).toHaveValue("You lose {tokens:change} tokens.");
  await expect(builder.saveButton()).toBeDisabled();
  await builder.close();

  await builder.edit("chest");
  const actions = await builder.openStatus("initial", "Consequences");
  await button(actions, "Add Consequence").last().click();
  await field(actions, "Action").selectOption({ label: "push" });
  await field(actions, "Target").selectOption({ label: "variable" });
  await field(actions, "Variable").selectOption({ label: "tokens" });
  await field(actions, "Value").fill("3");
  await button(actions, "Done").click();
  await builder.save();

  const file = await builder.saveZip(testInfo);
  const game = new GamePage(page);
  await game.open();
  await game.chooseStory(file);
  await game.skipIntro();
  expect(await game.command("push chest")).toContain("You win 3 tokens.");
});

test("variables: the sections of the form are closed, and show if something must be corrected", async ({ builder, page }, testInfo) => {
  const { modal } = builder;
  const text = field(modal, "Text in the inventory");
  const badge = modal.locator(".accordion-button").filter({ hasText: /^\s*Inventory/ }).locator(".badge");
  await builder.edit("tokens", "variable");
  await expect(text).toBeHidden();
  await expect(button(modal, "Add words")).toBeHidden();
  await builder.openSection("Inventory");
  await expect(badge).toHaveCount(0);
  await field(modal, "The player can take and drop it").check();
  await expect(badge).toBeHidden(); // the fields show what is wrong
  await builder.openSection("Words for the values");
  await expect(text).toBeHidden();
  await expect(badge).toHaveText("The name is required");
  await page.screenshot({ path: testInfo.outputPath("form.png") });
  await builder.openSection("Inventory");
  await field(modal, "What the player types, e.g. coins").fill("tokens");
  await text.fill("{tokens} brass tokens");
  await expect(badge).toHaveCount(0);
  await builder.save();
  await builder.edit("tokens", "variable");
  await expect(text).toBeHidden();
  await builder.close();
});

test("statuses: the closed section of the label shows what is wrong with it", async ({ builder }) => {
  await builder.edit("bell");
  await builder.addStatus();
  const section = builder.status().locator(".accordion-button").filter({ hasText: "Basic status information" });
  await expect(section).toHaveAttribute("aria-expanded", "true");
  await expect(section.locator(".badge")).toBeHidden();
  await builder.openSection("Consequences", builder.status());
  await expect(section.locator(".badge")).toHaveText("Label is required");
});
