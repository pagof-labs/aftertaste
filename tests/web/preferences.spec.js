import { test, expect } from "./fixtures.js";

const INVENTORIES = "Show the hidden locations in the builder";
const RESERVED_WORDS = "Show reserved words in the builder";
const PROTECTED_WORDS = "Always show protected words in the builder";
const DISTANT_LAYERS = "Show two layers above and below in the location map, instead of one";
const REVERSE_DIRECTIONS = "Auto-add reverse directions in a location status";

test.beforeEach(async ({ builder }) => {
  await builder.start("test.zip");
  await builder.openFolders();
});

const preferences = (builder) => builder.page.locator("#preferencesModalCanvas");
const preference = (builder, description) =>
  preferences(builder).locator(".preference-item").filter({ hasText: description }).getByRole("checkbox");

async function openPreferences(builder) {
  await builder.menu("Aftertaste builder", "Preferences");
  // the preferences are loaded again at the end of the transition: what is clicked before it is lost
  await expect(preferences(builder)).toHaveClass(/\bshow\b/);
  await expect(preferences(builder)).not.toHaveClass(/\bshowing\b/);
}

async function closePreferences(builder, button) {
  await preferences(builder).getByRole("button", { name: button, exact: true }).click();
  await expect(preferences(builder)).toBeHidden();
}

/** Changes the preferences: { description: whether it is enabled } */
async function setPreferences(builder, values) {
  await openPreferences(builder);
  for (const [description, value] of Object.entries(values)) await preference(builder, description).setChecked(value);
  await closePreferences(builder, "Save");
}

/** Checks whether the inventories and the reserved words are in the tab of the folders */
async function expectShown(builder, { inventories, reservedWords }) {
  await expect(builder.entity("garden")).toBeVisible();
  await expect(builder.entity("wrench", "word")).toBeVisible();
  await expect(builder.entity("lazlo inventory")).toHaveCount(inventories ? 1 : 0);
  await expect(builder.entity("restart", "word")).toHaveCount(reservedWords ? 1 : 0);
}

test("inventories and reserved words are shown at once", async ({ builder }) => {
  await expectShown(builder, { inventories: false, reservedWords: false });
  await setPreferences(builder, { [INVENTORIES]: true });
  await expectShown(builder, { inventories: true, reservedWords: false });
  await setPreferences(builder, { [INVENTORIES]: false, [RESERVED_WORDS]: true });
  await expectShown(builder, { inventories: false, reservedWords: true });
  // they are not part of the story
  await builder.expectNoChanges();
});

test("protected words are shown at once", async ({ builder }) => {
  // the name of a thing is protected
  await expect(builder.entity("pencil", "word")).toHaveCount(0);
  await setPreferences(builder, { [PROTECTED_WORDS]: true });
  await expect(builder.entity("pencil", "word")).toBeVisible();
  await expect(builder.entity("restart", "word")).toHaveCount(0);

  await setPreferences(builder, { [PROTECTED_WORDS]: false });
  await expect(builder.entity("pencil", "word")).toHaveCount(0);
});

test("a protected name which is also a synonym is shown in any case", async ({ builder }) => {
  await setPreferences(builder, { [PROTECTED_WORDS]: true });
  await builder.edit("pencil", "word");
  const synonym = builder.modal.getByLabel("New synonym", { exact: true });
  await synonym.fill("note");
  await synonym.press("Enter");
  await builder.save();
  await setPreferences(builder, { [PROTECTED_WORDS]: false });
  await expect(builder.entity("pencil", "word")).toHaveCount(0);
  await expect(builder.entity("note", "word")).toHaveCount(1);
  await openPreferences(builder);
  await expect(preference(builder, PROTECTED_WORDS)).toHaveAccessibleDescription(/synonyms of other names are shown in any case/);
});

test("the layers two away from the current one are shown at once on the map", async ({ builder }) => {
  const { page } = builder;
  const box = (name) => page.locator(".svelte-flow__node").filter({ has: page.locator(`.location-name button:text-is("${name}")`) });
  await builder.start("test-map.zip");
  await page.getByRole("tab", { name: "story map" }).click();
  await expect(box("landing")).toBeVisible();
  for (const name of ["attic", "crypt"]) await expect(box(name)).toHaveCount(0);

  await setPreferences(builder, { [DISTANT_LAYERS]: true });
  for (const name of ["attic", "crypt"]) await expect(box(name)).toHaveClass(/location-distant/);
  // only if the other layers are shown
  await page.getByLabel("Other layers").uncheck();
  for (const name of ["bedroom", "attic", "crypt"]) await expect(box(name)).toHaveCount(0);
  await page.getByLabel("Other layers").check();
  await expect(box("attic")).toBeVisible();

  await setPreferences(builder, { [DISTANT_LAYERS]: false });
  await expect(box("attic")).toHaveCount(0);
  await expect(box("landing")).toBeVisible();
});

test("the preferences are kept when the page is loaded again", async ({ builder }) => {
  await setPreferences(builder, { [INVENTORIES]: true, [RESERVED_WORDS]: true, [REVERSE_DIRECTIONS]: false });
  await builder.start("test.zip");
  await builder.openFolders();
  await expectShown(builder, { inventories: true, reservedWords: true });
  await openPreferences(builder);
  await expect(preference(builder, INVENTORIES)).toBeChecked();
  await expect(preference(builder, RESERVED_WORDS)).toBeChecked();
  await expect(preference(builder, REVERSE_DIRECTIONS)).not.toBeChecked();
});

test('"Cancel" changes nothing', async ({ builder }) => {
  await openPreferences(builder);
  await preference(builder, INVENTORIES).check();
  await preference(builder, REVERSE_DIRECTIONS).uncheck();
  await closePreferences(builder, "Cancel");
  await expectShown(builder, { inventories: false, reservedWords: false });

  await openPreferences(builder);
  await expect(preference(builder, INVENTORIES)).not.toBeChecked();
  await expect(preference(builder, REVERSE_DIRECTIONS)).toBeChecked();
});

test("the panel stays open if the preferences cannot be saved", async ({ builder }) => {
  await builder.page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error("the storage is full");
    };
  });
  await openPreferences(builder);
  await preference(builder, INVENTORIES).check();
  await preferences(builder).getByRole("button", { name: "Save", exact: true }).click();
  await expect(preferences(builder).getByText(/^Failed to save preference/)).toBeVisible();
  await expect(preference(builder, INVENTORIES)).toBeChecked();
  await closePreferences(builder, "Cancel");
  await expectShown(builder, { inventories: false, reservedWords: false });
});

test("chance maximum: the preference is for the new stories, and not for the open one", async ({ builder, page }, testInfo) => {
  const panel = preferences(builder);
  const max = panel.getByRole("textbox", { name: "Maximum of the variable chance in the new stories" });
  const save = panel.getByRole("button", { name: "Save", exact: true });
  const expectInStory = async (value) => {
    await builder.edit("chance", "automatic-variable");
    await expect(builder.modal.getByRole("textbox", { name: "Maximum" })).toHaveValue(value);
    await builder.close();
  };
  await openPreferences(builder);
  await expect(max).toHaveValue("60");
  await max.fill("1");
  await expect(panel.getByText("A whole number is required, at least 2")).toBeVisible();
  await expect(save).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath("wrong.png") });
  await max.fill("100");
  await closePreferences(builder, "Save");
  await expectInStory("60");

  await builder.menu("Story", "New story");
  await expect(builder.entity("can of beer")).toBeVisible();
  await expectInStory("100");

  // a wrong number is replaced by the default one
  await page.evaluate(() => localStorage.setItem("aftertaste-preferences", JSON.stringify({ "builder.chance-max": "x" })));
  await builder.start("test.zip");
  await openPreferences(builder);
  await expect(max).toHaveValue("60");
});

test("damaged preferences are replaced by the default ones", async ({ builder }) => {
  const store = (text) => builder.page.evaluate((value) => localStorage.setItem("aftertaste-preferences", value), text);
  await store("{ not JSON");
  await builder.start("test.zip");
  await openPreferences(builder);
  await expect(preference(builder, INVENTORIES)).not.toBeChecked();
  await expect(preference(builder, REVERSE_DIRECTIONS)).toBeChecked();

  // a value which is not a boolean, and a preference which does not exist
  await store(JSON.stringify({ "builder.show-inventory-locations": { a: 1 }, "builder.unknown": 5 }));
  await builder.start("test.zip");
  await openPreferences(builder);
  await expect(preferences(builder).locator(".preference-item")).toHaveCount(6);
  await expect(preference(builder, INVENTORIES)).not.toBeChecked();
});

test.describe("reverse directions", () => {
  const target = (status, direction) => status.locator(`#directionLocation_${direction}`);
  const targetName = (status, direction) => target(status, direction).locator("option:checked");

  /** Makes the east of the garden lead to the toolshed, and returns the directions of the toolshed */
  async function connect(builder) {
    await builder.edit("toolshed");
    await expect(targetName(await builder.openStatus("initial", "Directions"), "W")).toHaveText("");
    await builder.close();

    await builder.edit("garden");
    await target(await builder.openStatus("initial", "Directions"), "E").selectOption({ label: "toolshed" });
    await builder.save();

    await builder.edit("garden");
    await expect(targetName(await builder.openStatus("initial", "Directions"), "E")).toHaveText("toolshed");
    await builder.close();
    await builder.edit("toolshed");
    return builder.openStatus("initial", "Directions");
  }

  test("a direction creates also the one which leads back", async ({ builder }) => {
    // it is enabled if the user has not changed it
    await expect(targetName(await connect(builder), "W")).toHaveText("garden");
  });

  test("a direction does not create the reverse one if it is disabled", async ({ builder }) => {
    await setPreferences(builder, { [REVERSE_DIRECTIONS]: false });
    await expect(targetName(await connect(builder), "W")).toHaveText("");
  });
});
