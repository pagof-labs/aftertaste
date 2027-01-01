import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./fixtures.js";

const FILE = path.join(import.meta.dirname, "../../resources/brew/reserved.json");

// What the server answers for reserved.json. The real file is never written
let served;

test.beforeEach(async ({ builder, context }) => {
  served = { body: fs.readFileSync(FILE, "utf8") };
  await context.route("**/resources/brew/reserved.json", (route) => route.fulfill(served));
  await builder.open();
});

const panel = (builder) => builder.page.locator("#reservedWordsModalCanvas");
const saveButton = (builder) => panel(builder).getByRole("button", { name: "Save", exact: true });

async function openPanel(builder) {
  await builder.menu("Aftertaste builder", "Reserved words");
  await expect(panel(builder)).toHaveClass(/\bshow\b/);
  await expect(panel(builder)).not.toHaveClass(/\bshowing\b/);
}

/** Expands a section, given its title */
async function openSection(builder, title) {
  const section = panel(builder)
    .locator(".accordion-item")
    .filter({ has: builder.page.locator(".accordion-button").getByText(title) });
  await section.locator(".accordion-button").click();
  await expect(section.locator(".accordion-collapse")).toHaveClass(/\bshow\b/);
  return section;
}

const rowOf = (section, word) =>
  section.getByRole("row").filter({ has: section.page().getByLabel(`Synonyms of ${word}`, { exact: true }) });
const wordIn = (row) => row.getByLabel("Word", { exact: true });

/** Saves, and returns the contents of the downloaded file */
async function save(builder) {
  const downloading = builder.page.waitForEvent("download");
  await saveButton(builder).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("reserved.json");
  return fs.readFileSync(await download.path(), "utf8");
}

test("the words used by the engine are locked", async ({ builder }) => {
  await openPanel(builder);
  const section = await openSection(builder, "Verbs with one object");
  const row = rowOf(section, "examine");
  await expect(wordIn(row)).toBeDisabled();
  await expect(row.getByTitle("Used by the engine")).toBeVisible();
  await expect(row.getByRole("button", { name: "Delete examine" })).toHaveCount(0);

  await expect(saveButton(builder)).toBeDisabled();
  await section.getByLabel("Synonyms of examine", { exact: true }).fill("inspect");
  await expect(panel(builder).getByText("You have unsaved changes")).toBeVisible();
  await expect(saveButton(builder)).toBeEnabled();
  await panel(builder).getByRole("button", { name: "Discard changes" }).click();
  await expect(saveButton(builder)).toBeDisabled();
});

test("wait is among the verbs without an object, and is locked", async ({ builder }) => {
  await openPanel(builder);
  const section = await openSection(builder, "Verbs without an object");
  await expect(wordIn(rowOf(section, "wait"))).toBeDisabled();
  await expect(section.getByLabel("Synonyms of wait", { exact: true })).toHaveValue("z");
});

test("words are added, renamed and deleted, and new stories have them", async ({ builder }) => {
  await openPanel(builder);
  const section = await openSection(builder, "Prepositions");
  const before = JSON.parse(served.body);

  await wordIn(rowOf(section, "over")).fill("above");
  await rowOf(section, "through").getByRole("button", { name: "Delete through" }).click();
  await section.getByRole("button", { name: "Add word" }).click();
  await wordIn(section.getByRole("row").last()).fill("under");
  await section.getByLabel("Synonyms of under", { exact: true }).fill("below, beneath");

  // the server still has the old file: the page cannot know where the new one was saved
  const contents = await save(builder);
  await expect(panel(builder).getByText("resources/brew/reserved.json has not changed")).toBeVisible();
  await expect(saveButton(builder)).toBeEnabled();

  const prepositions = before.english.prepositions
    .filter(({ text }) => text !== "through")
    .map((word) => (word.text === "over" ? { ...word, text: "above" } : word));
  prepositions.push({ text: "under", synonyms: ["below", "beneath"] });
  // nothing else changes
  expect(JSON.parse(contents)).toEqual({ ...before, english: { ...before.english, prepositions } });

  served = { body: contents };
  expect(await save(builder)).toBe(contents);
  await expect(panel(builder).getByText("Saved. New stories will use these words.")).toBeVisible();
  await expect(saveButton(builder)).toBeDisabled();

  await panel(builder).getByRole("button", { name: "Close" }).click();
  await expect(panel(builder)).toBeHidden();
  await builder.menu("Aftertaste builder", "Preferences");
  const preferences = builder.page.locator("#preferencesModalCanvas");
  await expect(preferences).not.toHaveClass(/\bshowing\b/);
  await preferences.locator(".preference-item").filter({ hasText: "reserved words" }).getByRole("checkbox").check();
  await preferences.getByRole("button", { name: "Save", exact: true }).click();
  await expect(preferences).toBeHidden();
  await builder.menu("Story", "New story");
  await builder.openFolders();
  await expect(builder.entity("beneath", "word")).toBeVisible();
  await expect(builder.entity("above", "word")).toBeVisible();
  await expect(builder.entity("through", "word")).toHaveCount(0);
});

test("wrong words cannot be saved", async ({ builder }) => {
  await openPanel(builder);
  const section = await openSection(builder, "Prepositions");
  // by position, after the header: the labels of the row change with its word
  const { prepositions } = JSON.parse(served.body).english;
  const row = section.getByRole("row").nth(1 + prepositions.findIndex(({ text }) => text === "over"));
  await expect(wordIn(row)).toHaveValue("over");
  const errors = {
    "": "The word is required",
    "2nd": '"2nd" starts with a digit',
    "one two three four": '"one two three four" has more than 3 words',
    north: '"north" is also in Directions (north)',
  };
  for (const [word, error] of Object.entries(errors)) {
    await wordIn(row).fill(word);
    await expect(row.getByText(error, { exact: true })).toBeVisible();
    await expect(section.getByText("1 to fix")).toBeVisible();
    await expect(saveButton(builder)).toBeDisabled();
  }
  await wordIn(row).fill("above");
  await expect(section.getByText("to fix")).toHaveCount(0);
  await expect(saveButton(builder)).toBeEnabled();
});

test("an error is shown if the words cannot be loaded", async ({ builder }) => {
  served = { status: 500, body: "" };
  await openPanel(builder);
  await expect(panel(builder).getByText(/^Unable to load the reserved words: 500/)).toBeVisible();
  await expect(saveButton(builder)).toBeDisabled();
  await expect(panel(builder).locator(".accordion-item")).toHaveCount(0);
});
