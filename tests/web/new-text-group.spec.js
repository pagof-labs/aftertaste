// A new text group which is created from the transition or the finale of a status or of a consequence
import { test, expect } from "./fixtures.js";

const NEW = { label: "New text group…" };

const field = (scope, name) => scope.getByLabel(name, { exact: true });
const chosen = (scope, name) => field(scope, name).locator("option:checked");

/** Chooses "New text group…" in a list, and types the name without leaving the field, which is returned */
async function typeName(scope, name, text) {
  await field(scope, name).selectOption(NEW);
  const input = field(scope, "New text group");
  await expect(input).toBeFocused();
  await input.fill(text);
  return input;
}

test.beforeEach(async ({ builder }) => {
  await builder.start("test-consequences.zip");
  await builder.openFolders();
});

test("a text group is created from the status of a location, together with a new location", async ({ builder }) => {
  await builder.edit("start");
  let status = await builder.openStatus("initial");
  await (await typeName(status, "Transition", "prologue")).press("Enter");
  await expect(field(status, "Transition")).toBeFocused();
  await expect(chosen(status, "Transition")).toHaveText("prologue");
  // it can be chosen again, and renamed
  await field(status, "Finale").selectOption({ label: "prologue" });
  await field(status, "Finale").selectOption({ label: 'Rename "prologue"…' });
  await field(status, "New text group").fill("opening");
  await field(status, "New text group").press("Enter");
  await expect(chosen(status, "Transition")).toHaveText("opening");

  status = await builder.openStatus("initial", "Directions");
  const up = status.locator("#directionLocation_U");
  await up.selectOption({ label: "New location…" });
  await up.fill("attic");
  await up.press("Enter");
  await expect(up.locator("option:checked")).toHaveText("attic");
  await up.selectOption({ label: 'Rename "attic"…' });
  await up.fill("loft");
  await up.press("Escape");
  await expect(up.locator("option:checked")).toHaveText("attic");

  await builder.saveButton("Save and continue").click();
  await expect(builder.saveButton("Save and continue")).toBeDisabled();
  // the form has the saved text group: other changes can be saved
  status = await builder.openStatus("initial");
  await expect(chosen(status, "Transition")).toHaveText("opening");
  await field(status, "Finale").selectOption({ label: "None" });
  await builder.save();

  await expect(builder.entity("opening", "text-group")).toHaveCount(1);
  await expect(builder.entity("prologue", "text-group")).toHaveCount(0);
  await expect(builder.entity("attic")).toHaveCount(1);
  await builder.edit("start");
  status = await builder.openStatus("initial");
  await expect(chosen(status, "Transition")).toHaveText("opening");
  await expect(chosen(status, "Finale")).toHaveText("None");
});

test("a text group is created from the status of a character", async ({ builder }) => {
  await builder.edit("goblin");
  // saved while the name is being typed
  await typeName(await builder.openStatus("friendly"), "Transition", "friendship");
  await builder.save();
  await expect(builder.entity("friendship", "text-group")).toHaveCount(1);
  await builder.edit("goblin");
  await expect(chosen(await builder.openStatus("friendly"), "Transition")).toHaveText("friendship");
});

test("a text group is created from a consequence", async ({ builder }) => {
  await builder.edit("chest");
  const actions = await builder.openStatus("initial", "Consequences");
  await actions.getByRole("button", { name: "Add Consequence", exact: true }).click();
  await field(actions, "Action").selectOption({ label: "push" });
  await field(actions, "Target").selectOption({ label: "this" });

  // Escape restores the previous choice, also in what will be saved
  await field(actions, "Finale").selectOption({ label: "finale" });
  await (await typeName(actions, "Finale", "wrong")).press("Escape");
  await expect(chosen(actions, "Finale")).toHaveText("finale");
  await expect(builder.modal).toBeVisible();

  await (await typeName(actions, "Transition", "avalanche")).press("Enter");
  await actions.getByRole("button", { name: "Done", exact: true }).click();
  await expect(actions.getByText("Transition: avalanche")).toBeVisible();
  await expect(actions.getByText("Finale: finale")).toBeVisible();
  await builder.save();

  await expect(builder.entity("avalanche", "text-group")).toHaveCount(1);
  await expect(builder.entity("wrong", "text-group")).toHaveCount(0);
  await builder.edit("chest");
  await expect((await builder.openStatus("initial", "Consequences")).getByText("Transition: avalanche")).toBeVisible();
});

test("a text group which is not used any more is not created", async ({ builder }) => {
  await builder.edit("start");
  const status = await builder.openStatus("initial");
  await (await typeName(status, "Transition", "prologue")).press("Enter");
  await field(status, "Transition").selectOption({ label: "None" });
  await expect(field(status, "Finale").getByRole("option", { name: "prologue" })).toHaveCount(0);
  await field(status, "Description").fill("A changed place.");
  await builder.save();
  await expect(builder.entity("prologue", "text-group")).toHaveCount(0);
});
