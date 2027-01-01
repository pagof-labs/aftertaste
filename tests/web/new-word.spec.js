// A new word which is created from the action of a consequence or of a possibility
import { test, expect } from "./fixtures.js";

const field = (scope, name) => scope.getByLabel(name, { exact: true });
const chosen = (scope, name) => field(scope, name).locator("option:checked");
const button = (scope, name) => scope.getByRole("button", { name, exact: true });

/** Chooses one of the new words in the list of the actions, and types it without leaving the field, which is returned */
async function typeWord(scope, kind, text) {
  await field(scope, "Action").selectOption({ label: `New verb, ${kind}…` });
  const input = field(scope, "New word");
  await expect(input).toBeFocused();
  await input.fill(text);
  return input;
}

const chooseThis = (actions) => field(actions, "Target").selectOption({ label: "this" });

test.beforeEach(async ({ builder }) => {
  await builder.start("test-consequences.zip");
  await builder.openFolders();
});

test("a word is created from a consequence, and used also in a possibility", async ({ builder }) => {
  await builder.edit("chest");
  let status = await builder.openStatus("initial", "Consequences");
  await button(status, "Add Consequence").click();
  await (await typeWord(status, "2 complements", "polish")).press("Enter");
  await expect(chosen(status, "Action")).toHaveText("polish");
  await expect(field(status, "Preposition")).toBeVisible();
  // another kind has other fields
  await (await typeWord(status, "1 complement", "polish")).press("Enter");
  await expect(field(status, "Preposition")).toHaveCount(0);
  await chooseThis(status);
  await field(status, "Feedback").fill("It shines.");
  await button(status, "Done").click();
  await expect(status.getByText("polish this", { exact: true })).toBeVisible();

  status = await builder.openStatus("initial", "Possibilities");
  await button(status, "Add Possibility").click();
  await field(status, "Action").selectOption({ label: "polish" });
  await button(status, "Done").click();
  await expect(status.getByText("polish", { exact: true })).toBeVisible();
  await builder.save();

  await expect(builder.entity("polish", "word")).toHaveCount(1);
  await builder.edit("chest");
  await expect((await builder.openStatus("initial", "Consequences")).getByText("polish this", { exact: true })).toBeVisible();
  await expect(
    (await builder.openStatus("initial", "Possibilities")).getByText("polish", { exact: true }),
  ).toBeVisible();
  await builder.close();
  await builder.edit("polish", "word");
  await expect(field(builder.modal, "Word type").locator("option:checked")).toHaveText("_1_action");
});

test("a location can only have a word used alone, and the game understands it", async ({ builder, game }, testInfo) => {
  await builder.edit("start");
  // only the open section, because the directions have a feedback too
  const actions = (await builder.openStatus("initial", "Consequences")).locator(".accordion-collapse.show");
  await button(actions, "Add Consequence").click();
  await expect(field(actions, "Action").getByRole("option", { name: /^New verb/ })).toHaveText(["New verb, no complement…"]);
  await (await typeWord(actions, "no complement", "meditate")).press("Enter");
  await chooseThis(actions);
  await field(actions, "New status").selectOption({ label: "initial" });
  await field(actions, "Feedback").fill("You feel calm.");
  await builder.save();
  const file = await builder.saveZip(testInfo);

  await game.open();
  await game.chooseStory(file);
  await game.skipIntro();
  expect(await game.command("meditate")).toContain("You feel calm.");
});

test("a word which already exists is refused, and can be corrected", async ({ builder }) => {
  await builder.edit("goblin");
  const status = await builder.openStatus("initial", "Possibilities");
  await button(status, "Add Possibility").click();
  // a synonym of "take"
  const input = await typeWord(status, "1 complement", "Get");
  await expect(status.getByText("A word with this text already exists")).toBeVisible();
  await expect(button(status, "Done")).toBeDisabled();
  await expect(builder.saveButton()).toBeDisabled();
  await input.press("Enter");
  await field(status, "Action").selectOption({ label: 'Rename "Get"…' });
  await field(status, "New word").fill("tickle");
  await expect(status.getByText("A word with this text already exists")).toHaveCount(0);
  await builder.save();
  await expect(builder.entity("tickle", "word")).toHaveCount(1);
});

test("Escape restores the previous action, and the word is not created", async ({ builder }) => {
  await builder.edit("chest");
  const actions = await builder.openStatus("initial", "Consequences");
  await button(actions, "Add Consequence").click();
  await field(actions, "Action").selectOption({ label: "push" });
  await chooseThis(actions);
  await (await typeWord(actions, "no complement", "wrong")).press("Escape");
  await expect(chosen(actions, "Action")).toHaveText("push");
  await builder.save();
  await expect(builder.entity("wrong", "word")).toHaveCount(0);
  await builder.edit("chest");
  await expect((await builder.openStatus("initial", "Consequences")).getByText("push this", { exact: true })).toBeVisible();
});
