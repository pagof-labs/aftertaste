// A new location which is created from a direction of another one. In test-map.zip the island has no directions
import { test, expect } from "./fixtures.js";

const field = (status, direction) => status.locator(`#directionLocation_${direction}`);
const chosen = (status, direction) => field(status, direction).locator("option:checked");

/** Chooses "New location…" in a direction, and types the name without leaving the field */
async function typeName(status, direction, name) {
  await field(status, direction).selectOption({ label: "New location…" });
  await expect(field(status, direction)).toBeFocused();
  await field(status, direction).fill(name);
}

const getBox = (page, name) =>
  page.locator(".svelte-flow__node").filter({ has: page.locator(`.location-name button:text-is("${name}")`) });
const openMap = (page) => page.getByRole("tab", { name: "story map" }).click();

async function editIsland(builder) {
  await builder.openFolders();
  await builder.edit("island");
  return builder.openStatus("initial", "Directions");
}

let status;

test.beforeEach(async ({ builder }) => {
  await builder.start("test-map.zip");
  status = await editIsland(builder);
});

test("it is created with its way back, and shown on the map on the right side", async ({ builder, page }) => {
  await builder.modal.getByLabel("Folder").fill("world/sea");
  await typeName(status, "E", "coral reef");
  await field(status, "E").press("Enter");
  await expect(chosen(status, "E")).toHaveText("coral reef");
  await expect(field(status, "E")).toBeFocused();
  await builder.save();

  await openMap(page);
  const reef = getBox(page, "coral reef");
  await expect(reef).toBeInViewport({ ratio: 0.99 });
  await expect(page.getByLabel("island east to coral reef, and back west")).toBeAttached();
  // the view can still be moving while the boxes are measured
  await expect(async () => {
    const [from, to] = [await getBox(page, "island").boundingBox(), await reef.boundingBox()];
    expect(to.x).toBeGreaterThan(from.x + from.width);
    expect(to.y).toBeCloseTo(from.y, 0);
  }).toPass({ timeout: 10_000 });

  await reef.locator(".location-name button").click();
  await builder.waitForModal();
  await expect(builder.modal.getByLabel("Unique name")).toHaveValue("coral reef");
  await expect(builder.modal.getByLabel("Folder")).toHaveValue("world/sea");
});

test("the form can be saved while the name is being typed", async ({ builder, page }) => {
  await typeName(status, "U", "cloud");
  await builder.saveButton("Save and continue").click();
  await expect(builder.saveButton("Save and continue")).toBeDisabled();
  await expect(chosen(await builder.openStatus("initial", "Directions"), "U")).toHaveText("cloud");
  await builder.close();
  await openMap(page);
  // the map goes to the layer of the new location
  await expect(getBox(page, "cloud").getByRole("button", { name: "down to island" })).toBeVisible();
});

test("it can be chosen in other directions, and is created once", async ({ builder }) => {
  await typeName(status, "E", "reef");
  await field(status, "E").blur();
  await field(status, "N").selectOption({ label: "reef" });
  await field(status, "E").selectOption({ label: 'Rename "reef"…' });
  await expect(field(status, "E")).toHaveValue("reef");
  await field(status, "E").fill("coast");
  await field(status, "E").press("Enter");
  await expect(chosen(status, "N")).toHaveText("coast");
  await builder.save();
  await expect(builder.entity("coast")).toHaveCount(1);
  await expect(builder.entity("reef")).toHaveCount(0);
  status = await editIsland(builder);
  for (const direction of ["N", "E"]) await expect(chosen(status, direction)).toHaveText("coast");
});

test("it is not created if no direction uses it any more", async ({ builder }) => {
  await typeName(status, "E", "reef");
  await field(status, "E").press("Enter");
  await field(status, "E").selectOption({ label: "garden" });
  await expect(field(status, "N").getByRole("option", { name: "reef", exact: true })).toHaveCount(0);
  await builder.save();
  await expect(builder.entity("reef")).toHaveCount(0);
});

test("Escape or an empty name restore the previous choice", async ({ builder, dialogs }) => {
  await typeName(status, "E", "reef");
  await field(status, "E").press("Escape");
  await expect(chosen(status, "E")).toHaveText("");
  await expect(builder.modal).toBeVisible();
  await expect(builder.saveButton()).toBeDisabled();

  await field(status, "W").selectOption({ label: "garden" });
  await typeName(status, "W", "reef");
  await field(status, "W").fill(" ");
  await field(status, "W").blur();
  await expect(chosen(status, "W")).toHaveText("garden");

  // also while it is renamed
  await typeName(status, "E", "reef");
  await field(status, "E").press("Enter");
  await field(status, "E").selectOption({ label: 'Rename "reef"…' });
  await field(status, "E").fill("coast");
  await field(status, "E").press("Escape");
  await expect(chosen(status, "E")).toHaveText("reef");

  dialogs.expect(/unsaved changes/i);
  await builder.close();
  await expect(builder.entity("reef")).toHaveCount(0);
  await builder.expectNoChanges();
});

test("a name which is already used is refused, and can be corrected", async ({ builder, dialogs }) => {
  await typeName(status, "E", "garden");
  await field(status, "E").press("Enter");
  dialogs.expect(/"\garden" already exists/);
  await builder.saveButton().click();
  await expect(chosen(status, "E")).toHaveText("garden");
  await builder.expectNoChanges();

  await field(status, "E").selectOption({ label: 'Rename "garden"…' });
  await field(status, "E").fill("secret garden");
  await builder.save();
  await expect(builder.entity("secret garden")).toBeVisible();
});

test("it has no way back if the preference is disabled", async ({ builder, page }) => {
  await builder.close();
  await page.evaluate(() =>
    localStorage.setItem("aftertaste-preferences", JSON.stringify({ "builder.auto-save-reverse-directions": false })),
  );
  await builder.start("test-map.zip");
  status = await editIsland(builder);
  await typeName(status, "E", "reef");
  await builder.save();
  await openMap(page);
  await expect(page.getByRole("img", { name: "island east to reef", exact: true })).toBeAttached();
});
