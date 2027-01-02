// The color themes created by the author, which are in the browser and not only in the story
import fs from "node:fs";
import { test, expect } from "./fixtures.js";

const PANEL = "#themesModalCanvas";
const panel = (builder) => builder.page.locator(PANEL);
const field = (builder, label) => panel(builder).getByLabel(label, { exact: true });
const button = (builder, name) => panel(builder).getByRole("button", { name, exact: true });
const list = (builder, title) => panel(builder).getByRole("region", { name: title, exact: true }).getByRole("button");
const inPreview = (scope, text) => scope.getByRole("group", { name: "Preview of the game" }).getByText(text);

// the field of the story
const theme = (builder) => builder.storyForm.getByLabel("Color theme", { exact: true });
const chosen = (builder) => theme(builder).locator("option:checked");
const group = (builder, label) => theme(builder).locator(`optgroup[label="${label}"] option`);

async function openStyle(builder) {
  await builder.openStoryForm();
  await builder.openSection("Style of the game", builder.storyForm);
}

async function openThemes(builder, scope = builder.storyForm) {
  await scope.getByRole("button", { name: "Manage themes", exact: true }).click();
  await builder.waitForModal(panel(builder));
}

async function closeThemes(builder) {
  await button(builder, "Close").click();
  await expect(panel(builder)).toBeHidden();
}

/** Creates a theme from the selected one, which must have a name of its own */
async function create(builder, name, color) {
  await button(builder, "Duplicate").click();
  await field(builder, "Name of the theme").fill(name);
  await field(builder, "Normal text").fill(color);
  await button(builder, "Save").click();
  await expect(builder.lastToast).toContainText(`"${name}" saved`);
}

async function use(builder, label = "Use in the story") {
  await button(builder, label).click();
  await expect(panel(builder)).toBeHidden();
}

async function importFile(builder, file) {
  const chooser = builder.page.waitForEvent("filechooser");
  await button(builder, "Import…").click();
  await (await chooser).setFiles(file);
}

async function exportFile(builder, name, testInfo) {
  const downloading = builder.page.waitForEvent("download");
  await button(builder, name).click();
  const download = await downloading;
  const file = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(file);
  return file;
}

test.beforeEach(async ({ builder }) => {
  await builder.start("test.zip");
  await openStyle(builder);
});

test("a theme is created from another one, and used by two stories", async ({ builder, dialogs }) => {
  await theme(builder).selectOption("Paper");
  await openThemes(builder);
  // it starts from the theme of the form, which is ready-made and cannot be changed
  await expect(field(builder, "Name of the theme")).toHaveValue("Paper");
  await expect(field(builder, "Normal text")).toBeDisabled();
  await expect(button(builder, "Delete")).toBeHidden();
  await button(builder, "Duplicate").click();
  await expect(list(builder, "My themes")).toHaveText(["Paper copy"]);

  await field(builder, "Name of the theme").fill("amber");
  await expect(panel(builder).getByText('"amber" is a ready-made theme')).toBeVisible();
  await expect(button(builder, "Save")).toBeDisabled();
  await field(builder, "Name of the theme").fill("Dusk");
  await field(builder, "Normal text").fill("#123456");
  await expect(inPreview(panel(builder), "> take key")).toHaveCSS("color", "rgb(18, 52, 86)");
  await button(builder, "Save").click();
  await expect(list(builder, "My themes")).toHaveText(["Dusk"]);
  await expect(field(builder, "Background")).toHaveValue("#f7f1e3");
  await use(builder);
  await expect(chosen(builder)).toHaveText("Dusk");
  await expect(inPreview(builder.storyForm, "> take key")).toHaveCSS("color", "rgb(18, 52, 86)");
  await builder.saveStoryForm();

  dialogs.expect(/^$/); // the browser asks to leave the page, because the story is not saved
  await builder.start("test-map.zip");
  await openStyle(builder);
  await expect(theme(builder)).toHaveValue("aftertaste");
  await theme(builder).selectOption("Dusk");
  await expect(inPreview(builder.storyForm, "> take key")).toHaveCSS("color", "rgb(18, 52, 86)");
});

test("the font of the preview is not saved, and the unsaved changes are not lost by mistake", async ({
  builder,
  dialogs,
  page,
}) => {
  await openThemes(builder);
  await expect(field(builder, "Font of the preview")).toHaveValue("vt323");
  await field(builder, "Font of the preview").selectOption("Georgia");
  await expect(inPreview(panel(builder), "> take key")).toHaveCSS("font-family", "Georgia, serif");
  await create(builder, "Dusk", "#123456");

  await field(builder, "Error").fill("#654321");
  await expect(button(builder, "Use in the story")).toBeDisabled();
  dialogs.expect(/unsaved changes/, false);
  await list(builder, "Ready-made").first().click();
  await expect(field(builder, "Error")).toHaveValue("#654321");
  dialogs.expect(/unsaved changes/, false);
  await button(builder, "Close").click();
  await expect(panel(builder)).toBeVisible();
  await button(builder, "Discard changes").click();
  await expect(field(builder, "Error")).toHaveValue("#8b0000");

  // Escape closes only the panel, and then the one of the story, which has no changes
  await page.keyboard.press("Escape");
  await expect(panel(builder)).toBeHidden();
  await expect(builder.storyForm.getByLabel("Font", { exact: true })).toHaveValue("vt323");
  await expect(theme(builder)).toHaveValue("aftertaste");
  await page.keyboard.press("Escape");
  await expect(builder.storyForm).toBeHidden();
  await builder.expectNoChanges();
});

test("the copy of a story does not change with the theme, and works in another browser", async ({
  builder,
  dialogs,
  page,
}, testInfo) => {
  await openThemes(builder);
  await create(builder, "Dusk", "#123456");
  await use(builder);
  await builder.saveStoryForm();

  // the open form follows its theme, but the story changes only if it is saved
  await openStyle(builder);
  await openThemes(builder);
  await field(builder, "Name of the theme").fill("Night");
  await field(builder, "Normal text").fill("#654321");
  await button(builder, "Save").click();
  await closeThemes(builder);
  await expect(chosen(builder)).toHaveText("Night");
  await expect(group(builder, "Only in this story")).toHaveText(["Dusk"]);
  dialogs.expect(/You have unsaved changes/);
  await builder.closeStoryForm();
  await openStyle(builder);
  await expect(chosen(builder)).toHaveText("Dusk");
  await expect(inPreview(builder.storyForm, "> take key")).toHaveCSS("color", "rgb(18, 52, 86)");
  await builder.closeStoryForm();

  await page.evaluate(() => localStorage.clear());
  await builder.reload(testInfo);
  await openStyle(builder);
  await expect(chosen(builder)).toHaveText("Dusk");
  await expect(group(builder, "My themes")).toHaveCount(0);
  await expect(inPreview(builder.storyForm, "> take key")).toHaveCSS("color", "rgb(18, 52, 86)");
  // from the story to this browser
  await openThemes(builder);
  await expect(list(builder, "Only in this story")).toHaveText(["Dusk"]);
  await expect(field(builder, "Normal text")).toBeDisabled();
  await button(builder, "Add to my themes").click();
  await expect(list(builder, "My themes")).toHaveText(["Dusk"]);
  await expect(list(builder, "Only in this story")).toHaveCount(0);
  await expect(field(builder, "Normal text")).toBeEnabled();
});

test("a theme of the new stories is chosen, renamed and deleted from the preferences", async ({
  builder,
  dialogs,
  page,
}) => {
  await builder.closeStoryForm();
  const form = page.locator("#preferencesModalCanvas");
  const preferred = form.getByLabel("Color theme of the new stories", { exact: true });
  const openPreferences = async () => {
    await builder.menu("Builder", "Preferences");
    await builder.waitForModal(form);
  };
  const savePreferences = async () => {
    await form.getByRole("button", { name: "Save", exact: true }).click();
    await expect(form).toBeHidden();
  };
  await openPreferences();
  await openThemes(builder, form);
  await create(builder, "Dusk", "#123456");
  await use(builder, "Use for the new stories");
  await expect(preferred).toHaveValue("own:Dusk");
  await expect(inPreview(form, "> take key")).toHaveCSS("color", "rgb(18, 52, 86)");
  await savePreferences();

  await openPreferences();
  await openThemes(builder, form);
  await field(builder, "Name of the theme").fill("Night");
  await button(builder, "Save").click();
  await closeThemes(builder);
  await expect(preferred).toHaveValue("own:Night");
  await savePreferences();

  await builder.menu("Story", "New story");
  await expect(builder.title).toHaveValue("New Story");
  await openStyle(builder);
  await expect(chosen(builder)).toHaveText("Night");
  await builder.closeStoryForm();

  await openPreferences();
  await openThemes(builder, form);
  dialogs.expect(/delete the theme "Night"/, false);
  await button(builder, "Delete").click();
  await expect(list(builder, "My themes")).toHaveText(["Night"]);
  dialogs.expect(/delete the theme "Night"/, true);
  await button(builder, "Delete").click();
  await expect(list(builder, "My themes")).toHaveCount(0);
  await closeThemes(builder);
  await expect(preferred).toHaveValue("aftertaste");
  await savePreferences();
  await openStyle(builder);
  await expect(chosen(builder)).toHaveText("Night"); // the copy of the story
});

test("the themes are exported, and imported in another browser", async ({ builder, dialogs, page }, testInfo) => {
  await openThemes(builder);
  await create(builder, "Dusk", "#123456");
  await create(builder, "Dawn", "#abcdef");
  const one = await exportFile(builder, "Export", testInfo);
  expect(one).toMatch(/Dawn-theme\.json$/);
  expect(JSON.parse(fs.readFileSync(one, "utf8")).themes).toMatchObject([
    { name: "Dawn", colors: { text: "#abcdef" } },
  ]);
  const all = await exportFile(builder, "Export all my themes", testInfo);

  // the same themes ask nothing. One with other colors is replaced only if the user wants
  await importFile(builder, all);
  await expect(builder.lastToast).toContainText("2 themes imported");
  await list(builder, "My themes").filter({ hasText: "Dusk" }).click();
  await field(builder, "Normal text").fill("#000001");
  await button(builder, "Save").click();
  dialogs.expect(/other colors: "Dusk"/, false);
  await importFile(builder, all);
  await expect(builder.lastToast).toContainText('Theme "Dawn" imported');
  await list(builder, "My themes").filter({ hasText: "Dusk" }).click();
  await expect(field(builder, "Normal text")).toHaveValue("#000001");
  dialogs.expect(/other colors: "Dusk"/, true);
  await importFile(builder, all);
  await expect(builder.lastToast).toContainText("2 themes imported");
  await list(builder, "My themes").filter({ hasText: "Dusk" }).click();
  await expect(field(builder, "Normal text")).toHaveValue("#123456");

  dialogs.expect(/^Failed: the file has no themes/);
  await importFile(builder, { name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });

  await page.evaluate(() => localStorage.clear());
  await builder.start("test.zip");
  await openStyle(builder);
  await openThemes(builder);
  await expect(list(builder, "My themes")).toHaveCount(0);
  await importFile(builder, all);
  await expect(list(builder, "My themes")).toHaveText(["Dawn", "Dusk"]);
});
