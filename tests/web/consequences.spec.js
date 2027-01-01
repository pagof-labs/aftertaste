import { test, expect, GamePage } from "./fixtures.js";

test.beforeEach(async ({ builder }) => {
  await builder.start("test-consequences.zip");
  await builder.openFolders();
});

/** Opens an entity, and returns the section with the consequences of a status */
async function openActions(builder, name, status = "initial") {
  await builder.edit(name);
  return showActions(builder, status);
}

async function showActions(builder, status = "initial") {
  return (await builder.openStatus(status, "Consequences")).locator(".accordion-collapse.show");
}

/** The consequences of an action, e.g. "pull this" */
const group = (actions, label) =>
  actions.locator(".list-group").filter({ has: actions.page().getByText(label, { exact: true }) });

const field = (actions, label) => actions.getByLabel(label, { exact: true });
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const chosen = (actions, label) => field(actions, label).locator("option:checked");

/** Chooses the options of the selects, in order: each one can show the next ones */
async function choose(actions, options) {
  for (const [label, option] of Object.entries(options)) await field(actions, label).selectOption({ label: option });
}

test("the saved consequences are described", async ({ builder }) => {
  const lever = await openActions(builder, "lever");
  await expect(lever.locator(".list-group")).toHaveCount(1);
  await expect(group(lever, "pull this")).toContainText("hatch (initial): becomes visible");
  await expect(group(lever, "pull this")).toContainText("[C01] A hatch appears.");
  await builder.close();

  const chest = await openActions(builder, "chest");
  await expect(group(chest, "unlock this with key (initial)")).toContainText("this: status changes to open");
  await builder.close();

  const goblin = await openActions(builder, "goblin", "friendly");
  await expect(group(goblin, "hit this with hammer (initial)")).toContainText("this: status changes to dead");
  await expect(goblin.getByText("Finale: finale")).toBeVisible();
});

test("a consequence of an action on one thing is created", async ({ builder }) => {
  let actions = await openActions(builder, "chest");
  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "push", Target: "this", "New status": "open", Transition: "transition" });
  await expect(field(actions, "Preposition")).toHaveCount(0);
  await field(actions, "Feedback").fill("The lid opens.");
  await button(actions, "Done").click();
  await expect(group(actions, "push this")).toContainText("this: status changes to open");
  await builder.save();

  actions = await openActions(builder, "chest");
  const pushed = group(actions, "push this");
  await expect(pushed).toContainText("this: status changes to open");
  await expect(pushed).toContainText("The lid opens.");
  await expect(pushed.getByText("Transition: transition")).toBeVisible();
  // the others do not change
  await expect(actions.locator(".list-group")).toHaveCount(2);

  await button(pushed, "Edit").click();
  await expect(chosen(actions, "Action")).toHaveText("push");
  await expect(chosen(actions, "Target")).toHaveText("this");
  await expect(chosen(actions, "New status")).toHaveText("open");
  await expect(field(actions, "Feedback")).toHaveValue("The lid opens.");
});

test("a consequence of an action with another entity is created", async ({ builder }, testInfo) => {
  let actions = await openActions(builder, "bell");
  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "give", Preposition: "to", Type: "character", character: "goblin" });
  await choose(actions, { "in status": "friendly" });

  // what depends on a field is emptied with it
  await choose(actions, { character: "guard" });
  await expect(chosen(actions, "in status")).toHaveText("Any status");
  await choose(actions, { Type: "thing" });
  await expect(field(actions, "thing")).toHaveValue("");
  await expect(field(actions, "in status")).toHaveCount(0);
  await choose(actions, { Type: "character", character: "goblin", "in status": "friendly" });

  await choose(actions, { Target: "location", location: "start", "if in status": "initial" });
  // a location can only change status
  await expect(field(actions, "Visibility")).toHaveCount(0);
  await expect(field(actions, "Moves to")).toHaveCount(0);
  await expect(button(actions, "Done")).toBeDisabled();
  await choose(actions, { "New status": "loc2" });
  await button(actions, "Done").click();
  await builder.save();

  await builder.reopen("bell", testInfo);
  actions = await showActions(builder);
  await expect(group(actions, "give this to goblin (friendly)")).toContainText(
    "start (initial): status changes to loc2",
  );
});

test("an incomplete consequence cannot be saved", async ({ builder }) => {
  let actions = await openActions(builder, "bell");
  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "push" });
  await expect(actions.getByText("Complete the consequence to be able to save")).toBeVisible();
  await expect(button(actions, "Done")).toBeDisabled();
  await expect(builder.saveButton()).toBeDisabled();

  // collapsing the status does not lose it
  await button(builder.status("initial"), "Collapse status").click();
  await expect(builder.status("initial").locator(".accordion")).toHaveCount(0); // the end of the animation
  await expect(builder.saveButton()).toBeDisabled();
  actions = await showActions(builder);
  const incomplete = group(actions, "push this");
  await expect(incomplete.getByText("Incomplete")).toBeVisible();

  await button(incomplete, "Edit").click();
  await expect(chosen(actions, "Action")).toHaveText("push");
  await choose(actions, { Target: "this" });
  await button(actions, "Done").click();
  await expect(incomplete.getByText("Incomplete")).toBeHidden();
  await expect(incomplete).toContainText("this: no change");
  await expect(builder.saveButton()).toBeEnabled();
});

test("Cancel removes a new consequence, and restores a changed one", async ({ builder }) => {
  const actions = await openActions(builder, "lever");
  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "push", Target: "this" });
  await button(actions, "Cancel").click();
  await expect(actions.locator(".list-group")).toHaveCount(1);
  await expect(builder.saveButton()).toBeDisabled();

  await button(actions, "Edit").click();
  await choose(actions, { Action: "push", Visibility: "Becomes invisible" });
  await field(actions, "Feedback").fill("Nothing happens.");
  await expect(builder.saveButton()).toBeEnabled();
  await button(actions, "Cancel").click();
  await expect(group(actions, "pull this")).toContainText("hatch (initial): becomes visible");
  await expect(actions).toContainText("[C01] A hatch appears.");
  await expect(builder.saveButton()).toBeDisabled();
});

test("deleting a consequence asks for a confirmation", async ({ builder, dialogs }) => {
  let actions = await openActions(builder, "lever");
  dialogs.expect(/delete this consequence/, false);
  await button(actions, "Delete").click();
  await expect(actions.locator(".list-group")).toHaveCount(1);
  await expect(builder.saveButton()).toBeDisabled();

  dialogs.expect(/delete this consequence/, true);
  await button(actions, "Delete").click();
  await expect(actions.locator(".list-group")).toHaveCount(0);
  await builder.save();

  actions = await openActions(builder, "lever");
  await expect(button(actions, "Add Consequence")).toBeVisible();
  await expect(actions.locator(".list-group")).toHaveCount(0);
});

test("the three values of the visibility are saved", async ({ builder }) => {
  let actions = await openActions(builder, "lever");
  for (const [visibility, effect] of [
    ["Becomes invisible", "becomes invisible"],
    ["No change", "feedback only"],
    ["Becomes visible", "becomes visible"],
  ]) {
    await button(actions, "Edit").click();
    await choose(actions, { Visibility: visibility });
    await button(actions, "Done").click();
    await builder.save();

    actions = await openActions(builder, "lever");
    await expect(group(actions, "pull this")).toContainText(`hatch (initial): ${effect}`);
    await button(actions, "Edit").click();
    await expect(chosen(actions, "Visibility")).toHaveText(visibility);
    await button(actions, "Cancel").click();
  }
});

test("a changed consequence happens in the game", async ({ builder, context }) => {
  const actions = await openActions(builder, "lever");
  await button(actions, "Edit").click();
  await field(actions, "Feedback").fill("A hatch creaks open.");
  await button(actions, "Done").click();
  await builder.save();

  const opening = context.waitForEvent("page");
  await builder.menu("Story", "Play");
  const game = new GamePage(await opening);
  await game.skipIntro();
  expect(await game.command("examine hatch")).toContain("I don't know what you're talking about.");
  expect(await game.command("pull lever")).toContain("A hatch creaks open.");
  expect(await game.command("examine hatch")).toContain("HATCH INITIAL.");
});

test("a verb used alone has consequences on a character, also in the game", async ({ builder, context }, testInfo) => {
  await builder.edit("hero");
  let actions = await showActions(builder);
  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "chant" });
  await expect(actions.getByText("if this is the main character")).toBeVisible();
  await expect(field(actions, "Preposition")).toHaveCount(0);
  await choose(actions, { Target: "this", "Moves to": "cellar" });
  await field(actions, "Feedback").fill("You vanish.");
  await button(actions, "Done").click();
  await expect(group(actions, "chant")).toContainText("this: moves to cellar");
  await builder.save();

  await builder.reopen("hero", testInfo);
  actions = await showActions(builder);
  await expect(group(actions, "chant")).toContainText("You vanish.");
  await builder.close();

  const opening = context.waitForEvent("page");
  await builder.menu("Story", "Play");
  const game = new GamePage(await opening);
  await game.skipIntro();
  const printed = await game.command("chant");
  expect(printed).toContain("You vanish.");
  expect(printed).toContain("CELLAR INITIAL: a damp cellar.");
});

test("the action of a consequence can change from a verb with a name to one used alone, and back", async ({ builder }, testInfo) => {
  let actions = await openActions(builder, "lever");
  await button(actions, "Edit").click();
  await choose(actions, { Action: "sleep" });
  await expect(actions.getByText("while having this in the inventory")).toBeVisible();
  await button(actions, "Done").click();
  await builder.save();

  await builder.reopen("lever", testInfo);
  actions = await showActions(builder);
  await expect(actions.locator(".list-group")).toHaveCount(1);
  await expect(group(actions, "sleep")).toContainText("hatch (initial): becomes visible");
  await button(actions, "Edit").click();
  await choose(actions, { Action: "pull" });
  await button(actions, "Done").click();
  await builder.save();
  actions = await openActions(builder, "lever");
  await expect(actions.locator(".list-group")).toHaveCount(1);
  await expect(group(actions, "pull this")).toContainText("[C01] A hatch appears.");
});

test("a location has only verbs used alone, which its statuses inherit", async ({ builder }, testInfo) => {
  let actions = await openActions(builder, "start");
  await button(actions, "Add Consequence").click();
  // the verbs used alone, and what happens without a command
  await expect(field(actions, "Action").locator("optgroup")).toHaveCount(2);
  await expect(field(actions, "Action").locator('optgroup[label="Without a command"]')).toHaveCount(1);
  await expect(field(actions, "Action").locator("option", { hasText: /^pull$/ })).toHaveCount(0);
  await choose(actions, { Action: "sleep", Target: "this", "New status": "initial" });
  await field(actions, "Feedback").fill("You dream.");
  await button(actions, "Done").click();
  await expect(group(actions, "sleep")).toContainText("this: feedback only");

  // the clone does not go back to the first status
  await builder.addStatus("initial");
  await builder.status().getByLabel("Label", { exact: true }).fill("clone");
  await expect(group(await showActions(builder, "clone"), "sleep")).toContainText("this: feedback only");

  actions = await showActions(builder, "loc2");
  await expect(group(actions, "sleep").getByText("Inherited", { exact: true })).toBeVisible();
  await button(group(actions, "sleep"), "Override").click();
  await expect(group(actions, "sleep")).toContainText("this: feedback only");
  await button(group(actions, "wait"), "Negate").click();
  await builder.save();

  await builder.reopen("start", testInfo);
  await expect(group(await showActions(builder, "clone"), "sleep")).toContainText("this: feedback only");
  actions = await showActions(builder, "loc2");
  await expect(group(actions, "sleep").getByText("Overrides initial", { exact: true })).toBeVisible();
  await expect(group(actions, "sleep")).toContainText("this: feedback only");
  await expect(group(actions, "wait").getByText("Negated", { exact: true })).toBeVisible();
  await button(group(actions, "wait"), "Restore inherited").click();
  await expect(group(actions, "wait")).toContainText("this: status changes to loc5");
});

test("the target of a consequence can be in any status", async ({ builder }, testInfo) => {
  let actions = await openActions(builder, "bell");
  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "push", Target: "character", character: "goblin", "if in status": "Any status" });
  await choose(actions, { Visibility: "Becomes invisible" });
  await button(actions, "Done").click();
  await expect(group(actions, "push this")).toContainText("goblin (any status): becomes invisible");
  await builder.save();

  await builder.reopen("bell", testInfo);
  actions = await showActions(builder);
  const pushed = group(actions, "push this");
  await expect(pushed).toContainText("goblin (any status): becomes invisible");

  // the initial status is not the same as no change
  await button(pushed, "Edit").click();
  await expect(chosen(actions, "if in status")).toHaveText("Any status");
  await choose(actions, { "New status": "initial" });
  await button(actions, "Done").click();
  await expect(pushed).toContainText("goblin (any status): status changes to initial, becomes invisible");
  await builder.save();

  // and an exact status can be chosen again
  actions = await openActions(builder, "bell");
  await button(group(actions, "push this"), "Edit").click();
  await expect(chosen(actions, "New status")).toHaveText("initial");
  await choose(actions, { "if in status": "friendly" });
  await button(actions, "Done").click();
  await expect(group(actions, "push this")).toContainText("goblin (friendly): status changes to initial");
});

test("any status is selected by default when the target is chosen", async ({ builder }) => {
  const actions = await openActions(builder, "bell");
  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "push", Target: "character", character: "goblin" });
  await expect(chosen(actions, "if in status")).toHaveText("Any status");
  // also when the target changes
  await choose(actions, { "if in status": "friendly", "New status": "dead", character: "guard" });
  await expect(chosen(actions, "if in status")).toHaveText("Any status");
  await expect(chosen(actions, "New status")).toHaveText("No change");
  await choose(actions, { Visibility: "Becomes invisible" });
  await button(actions, "Done").click();
  await expect(group(actions, "push this")).toContainText("guard (any status): becomes invisible");

  // a saved status is kept
  await builder.save();
  const lever = await openActions(builder, "lever");
  await button(lever, "Edit").click();
  await expect(chosen(lever, "if in status")).toHaveText("initial");
});

test("the target of a consequence in any status can be the thing itself", async ({ builder }) => {
  const actions = await openActions(builder, "chest");
  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "push", Target: "thing", thing: "chest", "if in status": "Any status" });
  await choose(actions, { "New status": "initial" });
  await button(actions, "Done").click();
  const label = "chest (any status): status changes to initial";
  await expect(group(actions, "push this")).toContainText(label);

  // the status which inherits it does not change it into "this"
  const open = await showActions(builder, "open");
  await expect(group(open, "push this")).toContainText(label);
});

test("a consequence is added to an action, which is already filled in", async ({ builder }) => {
  let actions = await openActions(builder, "chest");
  const label = "unlock this with key (initial)";
  const add = button(actions, `Add Consequence to ${label}`);
  const { length: before } = await group(actions, label).getByRole("button", { name: "Edit" }).all();

  await add.click();
  // the action is only shown
  await expect(actions.getByText(label, { exact: true })).toBeVisible();
  for (const name of ["Action", "Preposition", "Type"]) await expect(field(actions, name)).toHaveCount(0);
  await expect(field(actions, "Target")).toHaveValue("");
  await expect(button(actions, "Done")).toBeDisabled();
  await expect(builder.saveButton()).toBeDisabled();
  await button(actions, "Cancel").click();
  await expect(group(actions, label).getByRole("button", { name: "Edit" })).toHaveCount(before);
  await expect(builder.saveButton()).toBeDisabled();

  await add.click();
  await choose(actions, { Target: "character", character: "goblin", Visibility: "Becomes invisible" });
  await button(actions, "Done").click();
  await builder.save();
  actions = await openActions(builder, "chest");
  await expect(group(actions, label)).toHaveCount(1);
  await expect(group(actions, label)).toContainText("this: status changes to open");
  await expect(group(actions, label)).toContainText("goblin (any status): becomes invisible");
});

test("a consequence can be added only to the actions which the status has itself", async ({ builder }) => {
  await builder.edit("start");
  const actions = await showActions(builder, "loc2");
  const add = button(actions, "Add Consequence to wait");
  const wait = group(actions, "wait");
  await expect(wait.getByText("Inherited", { exact: true })).toBeVisible();
  await expect(add).toHaveCount(0);
  await button(wait, "Negate").click();
  await expect(wait.getByText("Negated", { exact: true })).toBeVisible();
  await expect(add).toHaveCount(0);
  await button(wait, "Restore inherited").click();
  await button(wait, "Override").click();
  await add.click();
  await expect(actions.getByText("wait", { exact: true })).toBeVisible();
  await expect(field(actions, "Action")).toHaveCount(0);
  await expect(actions.getByText("while being here")).toBeVisible();
});

test("a hint says what the consequences are, until there is one", async ({ builder }) => {
  const actions = await openActions(builder, "pearl");
  const hint = actions.getByText("What happens when the player does something, or when time passes");
  await expect(hint).toBeVisible();
  await button(actions, "Add Consequence").click();
  await field(actions, "Action").selectOption({ label: "a turn passes" });
  await field(actions, "Target").selectOption({ label: "this" });
  await field(actions, "Feedback").fill("It ticks.");
  await button(actions, "Done").click();
  await expect(actions.getByText("a turn passes", { exact: true })).toBeVisible();
  await expect(hint).toHaveCount(0);
});

test("status condition: a consequence depends on the status of a thing and of a location", async ({ builder }, testInfo) => {
  let actions = await openActions(builder, "lever");
  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "push", Target: "this" });
  await field(actions, "Feedback").fill("Pushed.");
  const done = button(actions, "Done");

  await button(actions, "Add condition on a thing").click();
  const first = actions.getByRole("group", { name: "only if 1" });
  await choose(first, { Thing: "chest", Check: "status is", Status: "open" });
  await expect(done).toBeEnabled();
  // what depends on the check, or on the thing, is emptied with it
  await choose(first, { Check: "is not in", Location: "start" });
  await expect(field(first, "Status")).toHaveCount(0);
  await choose(first, { Check: "status is not" });
  await expect(field(first, "Status")).toHaveValue("");
  await expect(done).toBeDisabled();
  await choose(first, { Status: "open", Thing: "key" });
  await expect(field(first, "Status")).toHaveValue("");
  await choose(first, { Thing: "chest", Status: "open" });

  await button(actions, "Add condition on a location").click();
  const second = actions.getByRole("group", { name: "only if 2" });
  await expect(field(second, "Check").locator("option")).toHaveText(["status is", "status is not"]);
  await expect(field(second, "Location").locator("option", { hasText: "inventory" })).toHaveCount(0);
  await choose(second, { Location: "start", Status: "loc2" });
  await actions.page().screenshot({ path: testInfo.outputPath("status-conditions.png") });
  await done.click();
  await builder.save();

  actions = await openActions(builder, "lever");
  const pushed = group(actions, "push this");
  await expect(pushed.getByText("if chest is not open and start is loc2")).toBeVisible();
  await expect(button(pushed, "open")).toHaveCount(0);
  await button(pushed, "Edit").click();
  await expect(chosen(first, "Status")).toHaveText("open");
});

test("status condition: the clone of a status has its own condition on itself", async ({ builder }) => {
  let actions = await openActions(builder, "chest", "open");
  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "push", Target: "this" });
  await button(actions, "Add condition on a thing").click();
  await choose(actions.getByRole("group", { name: "only if 1" }), { Thing: "chest", Check: "status is", Status: "open" });
  await button(actions, "Done").click();
  await builder.addStatus("open");
  await builder.status().getByLabel("Label").fill("broken");
  await builder.save();

  actions = await openActions(builder, "chest", "broken");
  await expect(group(actions, "push this").getByText("if chest is broken")).toBeVisible();
});

test("any supplement: it is the default, and replaces the inherited specific ones", async ({ builder }, testInfo) => {
  // "unlock this with key (initial)" is in the initial status
  let actions = await openActions(builder, "chest", "open");
  const specific = () => group(actions, "unlock this with key (initial)");
  const general = () => group(actions, "unlock this with key (any status)");
  const badge = (scope, name) => scope.getByText(name, { exact: true });
  await expect(badge(specific(), "Inherited")).toBeVisible();

  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "unlock", Preposition: "with", Type: "thing", thing: "key" });
  await expect(chosen(actions, "in status")).toHaveText("Any status");
  await choose(actions, { Target: "this" });
  await field(actions, "Feedback").fill("It is already open.");
  await button(actions, "Done").click();
  await expect(badge(general(), "Overrides initial")).toBeVisible();
  await expect(specific()).toHaveCount(0);
  await builder.save();

  await builder.reopen("chest", testInfo);
  actions = await showActions(builder, "open");
  await expect(specific()).toHaveCount(0);
  await button(general(), "Edit").click();
  await expect(chosen(actions, "in status")).toHaveText("Any status");
  await button(actions, "Cancel").click();

  // a clone has it too
  await builder.addStatus("open");
  await builder.status().getByLabel("Label", { exact: true }).fill("broken");
  actions = await showActions(builder, "broken");
  await expect(badge(general(), "Overrides initial")).toBeVisible();

  await button(general(), "Restore inherited").click();
  await expect(badge(specific(), "Inherited")).toBeVisible();
  await expect(general()).toHaveCount(0);
});

test("any supplement: it is inherited and negated with the specific ones", async ({ builder }) => {
  let actions = await openActions(builder, "chest");
  await button(actions, "Add Consequence").click();
  await choose(actions, { Action: "unlock", Preposition: "with", Type: "thing", thing: "key", Target: "this" });
  await field(actions, "Feedback").fill("Click.");
  await button(actions, "Done").click();
  // in the same status each one has its own
  await expect(group(actions, "unlock this with key (initial)")).toBeVisible();
  const label = "unlock this with key (any status)";
  await expect(group(actions, label)).toBeVisible();

  actions = await showActions(builder, "open");
  await expect(group(actions, "unlock this with key (initial)")).toBeVisible();
  await button(group(actions, label), "Negate").click();
  await expect(group(actions, label).getByText("Negated", { exact: true })).toBeVisible();
  await expect(group(actions, "unlock this with key (initial)")).toHaveCount(0);
  await builder.save();

  actions = await openActions(builder, "chest", "open");
  await button(group(actions, label), "Restore inherited").click();
  await expect(group(actions, "unlock this with key (initial)")).toBeVisible();
});
