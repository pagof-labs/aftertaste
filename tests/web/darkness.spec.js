// The fields of the statuses about the light. The rules are tested in tests/darkness.test.cjs
import { test, expect, GamePage } from "./fixtures.js";

const field = (scope, name) => scope.getByLabel(name, { exact: true });
const chosen = (select) => select.locator("option:checked");

test("a location status is dark, with its own text, and the others inherit it", async ({ builder }, testInfo) => {
  await builder.start("test-map.zip");
  await builder.openFolders();
  await builder.edit("hall");
  const initial = await builder.openStatus("initial");
  await expect(chosen(field(initial, "Light"))).toHaveText("Lit");
  await expect(field(initial, "Description in the dark")).toHaveCount(0);

  // the value which it already has is not a change
  await field(initial, "Light").selectOption("Dark");
  await expect(builder.saveButton()).toBeEnabled();
  await field(initial, "Light").selectOption("Lit");
  await expect(builder.saveButton()).toBeDisabled();

  await field(initial, "Light").selectOption("Dark");
  await field(initial, "Description in the dark").fill("Something drips.");
  await builder.addStatus();
  await field(builder.status(), "Label").fill("bright");
  const bright = builder.status("bright");
  await expect(chosen(field(bright, "Light"))).toHaveText("Inherited: dark");
  await expect(field(bright, "Description in the dark")).toHaveAttribute("placeholder", "Something drips.");
  await field(bright, "Light").selectOption("Lit");
  await expect(field(bright, "Description in the dark")).toHaveCount(0);
  // the other fields do not change it
  await field(bright, "Description").fill("A bright hall.");
  await builder.save();

  await builder.reopen("hall", testInfo);
  const saved = await builder.openStatus("initial");
  await expect(chosen(field(saved, "Light"))).toHaveText("Dark");
  await expect(field(saved, "Description in the dark")).toHaveValue("Something drips.");
  await expect(chosen(field(await builder.openStatus("bright"), "Light"))).toHaveText("Lit");
});

for (const [name, type] of [
  ["big hammer", "thing"],
  ["goblin", "character"],
]) {
  test(`a ${type} gives light, and another status does not`, async ({ builder }, testInfo) => {
    await builder.start(type === "thing" ? "test.zip" : "test-consequences.zip");
    await builder.openFolders();
    await builder.edit(name, type);
    const initial = await builder.openStatus("initial");
    await field(initial, "Gives light").selectOption("Yes");
    await builder.addStatus();
    await field(builder.status(), "Label").fill("off");
    const off = builder.status("off");
    await expect(chosen(field(off, "Gives light"))).toHaveText("Inherited: yes");
    await builder.save();

    // "No" and the inherited value are different, also if the saved one is empty
    await builder.edit(name, type);
    const saved = await builder.openStatus("off");
    await expect(chosen(field(saved, "Gives light"))).toHaveText("Inherited: yes");
    await field(saved, "Gives light").selectOption("No");
    await expect(builder.saveButton()).toBeEnabled();
    await builder.save();

    await builder.reopen(name, testInfo);
    await expect(chosen(field(await builder.openStatus("initial"), "Gives light"))).toHaveText("Yes");
    await expect(chosen(field(await builder.openStatus("off"), "Gives light"))).toHaveText("No");
  });
}

test("a dark place of the builder is dark in the game", async ({ builder, context }) => {
  await builder.start("test.zip");
  await builder.openFolders();
  await builder.edit("toolshed");
  const initial = await builder.openStatus("initial");
  await field(initial, "Light").selectOption("Dark");
  await field(initial, "Description in the dark").fill("Something drips.");
  await builder.save();
  const opening = context.waitForEvent("page");
  await builder.menu("Story", "Play");
  const game = new GamePage(await opening);
  await game.skipIntro();
  expect(await game.command("look")).toContain("Something drips.");
});

test("a consequence has a condition on the light", async ({ builder }, testInfo) => {
  await builder.start("test-consequences.zip");
  await builder.openFolders();
  await builder.edit("goblin", "character");
  const actions = await builder.openStatus("initial", "Consequences");
  await actions.getByRole("button", { name: "Add Consequence", exact: true }).click();
  await field(actions, "Action").selectOption({ label: "push" });
  await field(actions, "Target").selectOption({ label: "this" });
  await actions.getByRole("button", { name: "Add condition on the light", exact: true }).click();
  const select = actions.getByRole("group", { name: "only if 1" }).getByLabel("Light");
  await expect(chosen(select)).toHaveText("it is dark");
  await select.selectOption("it is lit");
  await actions.getByRole("button", { name: "Done", exact: true }).click();
  await expect(actions.getByText("if it is lit")).toBeVisible();
  await builder.save();

  await builder.reopen("goblin", testInfo, "character");
  await expect((await builder.openStatus("initial", "Consequences")).getByText("if it is lit")).toBeVisible();
});

test("a consequence has a condition on the light which its location needs", async ({ builder }, testInfo) => {
  await builder.start("test-consequences.zip");
  await builder.openFolders();
  await builder.edit("goblin", "character");
  const actions = await builder.openStatus("initial", "Consequences");
  await actions.getByRole("button", { name: "Add Consequence", exact: true }).click();
  await field(actions, "Action").selectOption({ label: "push" });
  await field(actions, "Target").selectOption({ label: "this" });
  await actions.getByRole("button", { name: "Add condition on the light", exact: true }).click();
  const select = actions.getByRole("group", { name: "only if 1" }).getByLabel("Light");
  await select.selectOption("its location needs a light");
  // the other type of condition, and back
  await select.selectOption("it is lit");
  await select.selectOption("its location does not need a light");
  await expect(chosen(select)).toHaveText("its location does not need a light");
  await actions.getByRole("button", { name: "Done", exact: true }).click();
  await builder.save();

  await builder.reopen("goblin", testInfo, "character");
  const saved = await builder.openStatus("initial", "Consequences");
  await expect(saved.getByText("if its location does not need a light")).toBeVisible();
});
