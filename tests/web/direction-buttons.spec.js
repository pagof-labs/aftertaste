// The buttons with the names of the directions, which open the form of the location where an exit leads
import { test, expect } from "./fixtures.js";

const UNSAVED = /You have unsaved changes/;

test("the button of a direction opens the connected location", async ({ builder, dialogs }) => {
  await builder.start("test.zip");
  await builder.openFolders();
  await builder.edit("garden");
  const { modal } = builder;
  const name = modal.locator("#editModalCanvasLabel").first();
  let status = await builder.openStatus("initial", "Directions");
  const button = (label) => status.getByRole("button", { name: label, exact: true });
  const field = (direction) => status.locator(`#directionLocation_${direction}`);

  // with a verb too, and only if there is a location
  await expect(field("N").locator("option:checked")).toHaveText("tower");
  await expect(button("N")).toBeEnabled();
  await expect(button("NW")).toBeDisabled();

  // all of the same size, smaller than btn-sm
  const sizes = await status
    .locator(".accordion-collapse.show .direction-button")
    .evaluateAll((all) => all.map(({ offsetWidth, offsetHeight }) => `${offsetWidth}x${offsetHeight}`));
  expect(sizes).toHaveLength(10);
  expect(new Set(sizes).size).toBe(1);
  expect(Number(sizes[0].split("x")[1])).toBeLessThan(28);

  // an unsaved exit counts, but the changes are not lost without asking
  await field("NW").selectOption({ label: "toolshed" });
  await expect(button("NW")).toBeEnabled();
  dialogs.expect(UNSAVED, false);
  await button("NW").click();
  await expect(name).toHaveText("garden");
  await expect(field("NW").locator("option:checked")).toHaveText("toolshed");
  dialogs.expect(UNSAVED, true);
  await button("N").click();
  await expect(name).toHaveText("tower");

  // the changes were discarded, and without changes there is no question
  await builder.close();
  await builder.edit("garden");
  status = await builder.openStatus("initial", "Directions");
  await expect(button("NW")).toBeDisabled();
  await button("N").click();
  await expect(name).toHaveText("tower");
  await builder.close();
  await builder.expectNoChanges();
});

test("the button of an inherited exit works, and not that of a negated or new one", async ({ builder, dialogs }) => {
  await builder.start("test.zip");
  await builder.openFolders();
  await builder.edit("garden");
  await builder.addStatus();
  await builder.status().getByLabel("Label", { exact: true }).fill("night");
  const status = await builder.openStatus("night", "Directions");
  const north = status.getByRole("button", { name: "N", exact: true });
  await expect(status.locator(".accordion-collapse.show").getByText("Inherited", { exact: true })).toBeVisible();
  await expect(north).toBeEnabled();
  await status.locator("#directionLocation_N").selectOption({ label: "No exit" });
  await expect(north).toBeDisabled();
  await status.locator("#directionLocation_N").selectOption({ label: "New location…" });
  await status.locator("#directionLocation_N").fill("moon");
  await status.locator("#directionLocation_N").press("Enter");
  await expect(status.locator("#directionLocation_N option:checked")).toHaveText("moon");
  await expect(north).toBeDisabled();
  dialogs.expect(UNSAVED, true);
  await builder.close();
});

test("a compass replaces the directions while their section is closed", async ({ builder, dialogs }) => {
  await builder.start("test.zip");
  await builder.openFolders();
  await builder.edit("garden");
  const { modal } = builder;
  const name = modal.locator("#editModalCanvasLabel").first();
  const compass = (label) => builder.status(label).getByRole("group", { name: "Connected locations" });
  const button = (label, scope = compass("initial")) => scope.getByRole("button", { name: label, exact: true });

  await builder.status("initial").getByRole("button", { name: "Expand status" }).click();
  await expect(compass("initial").getByRole("button")).toHaveText(["NW", "N", "NE", "W", "UP", "DOWN", "E", "SW", "S", "SE"]);
  await expect(button("N")).toBeEnabled();
  await expect(button("NW")).toBeDisabled();

  // it is hidden while the section is open, and then it has the unsaved changes
  const status = await builder.openStatus("initial", "Directions");
  await expect(compass("initial")).toBeHidden();
  await status.locator("#directionLocation_NW").selectOption({ label: "toolshed" });
  await status.locator("#directionLocation_N").selectOption({ index: 0 });
  await builder.openStatus("initial", "Actions"); // closes the other section
  await expect(button("NW")).toBeEnabled();
  await expect(button("N")).toBeDisabled();
  dialogs.expect(UNSAVED, false);
  await button("NW").click();
  await expect(name).toHaveText("garden");
  dialogs.expect(UNSAVED, true);
  await button("NW").click();
  await expect(name).toHaveText("toolshed");
});
