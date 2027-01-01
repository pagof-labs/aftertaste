// What a status inherits from the initial one: how it is shown, overridden, negated and restored
import { test, expect } from "./fixtures.js";

const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const badge = (scope, name) => scope.getByText(name, { exact: true });

/** The section which is open in a status */
const openSection = async (builder, label, section) =>
  (await builder.openStatus(label, section)).locator(".accordion-collapse.show");

const addStatus = async (builder, label) => {
  await builder.addStatus();
  await builder.status().getByLabel("Label", { exact: true }).fill(label);
};

test.describe("in test.zip", () => {
  test.beforeEach(async ({ builder }) => {
    await builder.start("test.zip");
    await builder.openFolders();
  });

  test("a new status inherits, and nothing is saved in it", async ({ builder }, testInfo) => {
    await builder.edit("garden");
    await expect(
      builder.modal.getByRole("group", { name: "Add status" }).locator(".dropdown-toggle"),
    ).toHaveText(/inheriting from "initial"/);
    await addStatus(builder, "night");
    await builder.save();
    await builder.reopen("garden", testInfo);

    const image = await openSection(builder, "night", "Image");
    await expect(badge(image, "Inherited")).toBeVisible();
    await expect(button(image, "Remove Image")).toHaveCount(0);
    const directions = await openSection(builder, "night", "Directions");
    await expect(badge(directions, "Inherited")).toHaveCount(1);
    await expect(directions.locator("#directionLocation_N option:checked")).toHaveText("tower (inherited)");
    // the initial status has nothing to inherit
    await expect(badge(await openSection(builder, "initial", "Directions"), "Inherited")).toHaveCount(0);
  });

  test("an image is negated, restored and overridden", async ({ builder, dialogs }, testInfo) => {
    await builder.edit("garden");
    await addStatus(builder, "night");
    let image = await openSection(builder, "night", "Image");
    const thumbnail = button(image, "Open image in full size");
    await expect(thumbnail).toBeVisible();
    await button(image, "Negate").click();
    await expect(badge(image, "Negated")).toBeVisible();
    await expect(thumbnail).toHaveCount(0);
    await builder.save();

    await builder.reopen("garden", testInfo);
    image = await openSection(builder, "night", "Image");
    await expect(badge(image, "Negated")).toBeVisible();
    await button(image, "Restore inherited").click();
    await expect(badge(image, "Inherited")).toBeVisible();

    const chooser = builder.page.waitForEvent("filechooser");
    await button(image, "Set Image").click();
    await (await chooser).setFiles({
      name: "a.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="77" height="50"></svg>'),
    });
    await expect(badge(image, "Overrides initial")).toBeVisible();
    dialogs.expect(/The one of the initial status will be shown/);
    await button(image, "Remove Image").click();
    await expect(badge(image, "Inherited")).toBeVisible();
  });

  test("a direction is overridden, negated and restored, and follows the unsaved changes", async ({ builder }, testInfo) => {
    await builder.edit("garden");
    await addStatus(builder, "night");
    let night = await openSection(builder, "night", "Directions");
    const north = () => night.locator("#directionLocation_N");
    const verb = () => night.locator("#directionVerb_N");

    // only the verb: the location is copied
    await expect(verb().locator("option:checked")).toHaveText("fly");
    await verb().selectOption("go");
    await expect(badge(night, "Overrides initial")).toBeVisible();
    // the badge is next to the label of its direction
    await expect(night.getByText(/^\s*N\s+Overrides initial\s*$/)).toBeVisible();
    await expect(badge(night, "Overrides initial")).toHaveAttribute("title", "It replaces the north exit of the initial status");
    await expect(north().locator("option:checked")).toHaveText("tower");
    await north().selectOption({ label: "tower (inherited)" });
    await expect(badge(night, "Inherited")).toBeVisible();
    await expect(verb().locator("option:checked")).toHaveText("fly");

    // what changes in the initial status is inherited before it is saved
    const initial = await openSection(builder, "initial", "Directions");
    await initial.locator("#directionLocation_N").selectOption({ label: "toolshed" });
    await expect(north().locator("option").first()).toHaveText("toolshed (inherited)");
    await initial.locator("#directionLocation_N").selectOption({ label: "tower" });

    await north().selectOption({ label: "No exit" });
    await expect(badge(night, "Negated")).toBeVisible();
    await expect(verb()).toBeDisabled();
    await builder.save();

    await builder.reopen("garden", testInfo);
    night = await openSection(builder, "night", "Directions");
    await expect(north().locator("option:checked")).toHaveText("No exit");
    await north().selectOption({ label: "tower (inherited)" });
    await builder.save();
    await builder.edit("garden");
    night = await openSection(builder, "night", "Directions");
    await expect(badge(night, "Inherited")).toHaveCount(1);
  });

  test("a possibility is overridden, negated and restored", async ({ builder, dialogs }, testInfo) => {
    await builder.edit("lazlo");
    // those of this status are negated in the story
    let section = await openSection(builder, "suicidal", "Possibilities");
    const fly = () => section.locator(".list-group-item").filter({ hasText: "fly" });
    await expect(badge(section, "Negated")).toHaveCount(2);
    await button(fly(), "Restore inherited").click();
    await expect(badge(fly(), "Inherited")).toBeVisible();
    await expect(button(fly(), "Edit")).toHaveCount(0);

    await button(fly(), "Override").click();
    await section.getByLabel("Feedback").fill("Why not?");
    await button(section, "Done").click();
    await expect(badge(fly(), "Overrides initial")).toBeVisible();
    await expect(fly()).toHaveCount(1);
    await builder.save();

    await builder.reopen("lazlo", testInfo);
    section = await openSection(builder, "suicidal", "Possibilities");
    await expect(fly()).toContainText("Why not?");
    dialogs.expect(/The one of the initial status will apply again/);
    await button(fly(), "Delete").click();
    await expect(badge(fly(), "Inherited")).toBeVisible();
    await button(fly(), "Negate").click();
    await expect(badge(fly(), "Negated")).toBeVisible();
    await expect(fly()).not.toContainText("Why not?");
  });

  test("an action is overridden, negated and restored as a whole", async ({ builder, dialogs }, testInfo) => {
    await builder.edit("toolshed door");
    let section = await openSection(builder, "open", "Consequences");
    const open = () => section.locator(".list-group").filter({ hasText: "open this" });
    const items = () => open().locator(".list-group-item");
    await expect(badge(open(), "Negated")).toBeVisible();
    await button(open(), "Restore inherited").click();
    await expect(badge(open(), "Inherited")).toBeVisible();
    const count = await items().count();
    expect(count).toBeGreaterThan(2); // the action and its consequences
    // "this" is the status which inherits
    await expect(open()).toContainText("this:");
    await expect(button(open(), "Edit")).toHaveCount(0);

    await button(open(), "Override").click();
    await expect(badge(open(), "Overrides initial")).toBeVisible();
    await expect(items()).toHaveCount(count);
    dialogs.expect(/delete this consequence\?$/);
    await button(open(), "Delete").first().click();
    await expect(items()).toHaveCount(count - 1);
    await builder.save();

    await builder.reopen("toolshed door", testInfo);
    section = await openSection(builder, "open", "Consequences");
    await expect(badge(open(), "Overrides initial")).toBeVisible();
    await expect(items()).toHaveCount(count - 1);
    await button(open(), "Restore inherited").click();
    await expect(items()).toHaveCount(count);
    await button(open(), "Negate").click();
    await expect(badge(open(), "Negated")).toBeVisible();
    // it was saved with an override
    await builder.save();
    await builder.edit("toolshed door");
    section = await openSection(builder, "open", "Consequences");
    await expect(badge(open(), "Negated")).toBeVisible();
  });

  test("a clone copies the negations", async ({ builder }) => {
    await builder.edit("toolshed door");
    const saved = await openSection(builder, "open", "Consequences");
    const restore = button(saved, "Restore inherited");
    await expect(restore).toHaveCount(1);
    await expect(builder.saveButton()).toBeDisabled();
    await builder.addStatus("open");
    await builder.status().getByLabel("Label", { exact: true }).fill("ajar");
    const section = await openSection(builder, "ajar", "Consequences");
    await expect(badge(section, "Negated")).toHaveCount(1);
  });
});

test("direction feedback: an inherited one is overridden, emptied and restored", async ({ builder }, testInfo) => {
  await builder.start("test.zip");
  await builder.openFolders();
  await builder.edit("garden");
  const initial = await openSection(builder, "initial", "Directions");
  await initial.locator("#directionFeedback_U").fill("Only the sky.");
  await addStatus(builder, "night");
  let night = await openSection(builder, "night", "Directions");
  const feedback = () => night.locator("#directionFeedback_U");
  const chosen = () => night.locator("#directionLocation_U option:checked");
  await expect(feedback()).toHaveValue("Only the sky.");
  await expect(chosen()).toHaveText("No exit (inherited)");

  // the inherited text does not come back while the user types
  await feedback().fill("");
  await expect(feedback()).toHaveValue("");
  await expect(chosen()).toHaveText("No exit");
  await feedback().pressSequentially("Stars.");
  await expect(feedback()).toHaveValue("Stars.");
  await builder.save();

  await builder.reopen("garden", testInfo);
  night = await openSection(builder, "night", "Directions");
  await expect(feedback()).toHaveValue("Stars.");
  await night.locator("#directionLocation_U").selectOption({ label: "No exit (inherited)" });
  await expect(feedback()).toHaveValue("Only the sky.");
});

test("an inherited exit is marked, negated and restored on the map", async ({ builder, page }) => {
  await builder.start("test-map.zip");
  await page.getByRole("tab", { name: "story map" }).click();
  const pantry = page.locator(".svelte-flow__node").filter({ has: page.locator('.location-name button:text-is("pantry")') });
  const form = page.getByRole("dialog");
  const status = form.getByLabel("Status");
  const open = async (name) => {
    await button(pantry, name).click();
    await expect(form).toBeVisible();
  };

  await open("Add exit north");
  await form.getByLabel("Target location").selectOption({ label: "island" });
  await button(form, "Save").click();
  await expect(form).toHaveCount(0);

  await open("Edit exit north");
  await expect(status.locator("option")).toHaveText(["initial → island", "open → island (inherited)"]);
  await status.selectOption({ index: 1 });
  await expect(badge(form, "Inherited")).toBeVisible();
  await button(form, "Remove").click();
  await expect(form).toHaveCount(0);

  await open("Edit exit north");
  await expect(status.locator("option")).toHaveText(["initial → island", "open: no exit"]);
  await status.selectOption({ index: 1 });
  await expect(badge(form, "Negated")).toBeVisible();
  await button(form, "Restore inherited").click();
  await expect(form).toHaveCount(0);
  await open("Edit exit north");
  await expect(status.locator("option").nth(1)).toHaveText("open → island (inherited)");
});
