// What the tests of the pages have in common: the pages in a browser which reports their errors, and the actions of the user
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { test as base, expect } from "@playwright/test";

const STORIES = path.join(import.meta.dirname, "../../resources/brew/stories");

/** The path of a bundled story, e.g. "test.zip" */
export const storyPath = (file) => path.join(STORIES, file);

const COVERAGE = path.join(import.meta.dirname, "../../node_modules/.cache/coverage");

/** For scripts/coverage.js: saves what was executed in a page and in its worker, which lose it when they are closed */
async function saveCoverage(page) {
  for (const target of [page, ...page.workers()]) {
    const counters = await target.evaluate(() => globalThis.__coverage__);
    if (!counters) continue; // an empty page
    fs.writeFileSync(path.join(COVERAGE, "web", `${crypto.randomUUID()}.json`), JSON.stringify(counters));
  }
}

/** Loads the bundles with the counters, instead of those in the root of the repo */
async function collectCoverage(context) {
  await context.route(/\/(main|svg|game|builder)-bundle\.js/, (route) =>
    route.fulfill({
      path: path.join(COVERAGE, "bundles", path.basename(new URL(route.request().url()).pathname)),
      contentType: "text/javascript",
    })
  );
  context.on("page", (page) => {
    const goto = page.goto.bind(page);
    page.goto = async (...args) => {
      await saveCoverage(page);
      return goto(...args);
    };
  });
}

/** The game: index.html */
class GamePage {
  constructor(page) {
    this.page = page;
    this.history = page.locator("#terminal-history");
    this.input = page.locator("#terminal-prompt-input");
  }

  async open() {
    await this.page.goto("/index.html");
    await expect(this.page.locator("#start")).toBeVisible();
  }

  async chooseStory(file) {
    const chooser = this.page.waitForEvent("filechooser");
    await this.page.getByRole("button", { name: "Load story from .zip file..." }).click();
    await (await chooser).setFiles(file);
  }

  /** Loads a story, and plays it until the first prompt */
  async start(file) {
    await this.open();
    await this.chooseStory(storyPath(file));
    await this.skipIntro();
  }

  /** Presses ENTER at the end of the header and of the intro, until the first prompt. An empty prompt ignores it */
  async skipIntro() {
    await expect(this.page.locator("#terminal")).toBeVisible();
    await expect(async () => {
      await this.page.keyboard.press("Enter");
      await expect(this.input).toBeVisible({ timeout: 250 });
    }).toPass({ timeout: 15_000 });
  }

  async waitForPrompt() {
    await expect(this.input).toBeVisible();
  }

  /** Types a command, without waiting for the answer */
  async type(text) {
    await this.input.fill(text);
    await this.input.press("Enter");
  }

  /** Types a command, waits until the prompt is open again, and returns what was printed after the command */
  async command(text) {
    const lines = this.history.locator("p");
    const before = await lines.count();
    await this.type(text);
    // the prompt is emptied when it is closed, and shown when it is open again
    await expect(this.input).toHaveValue("");
    await this.waitForPrompt();
    const printed = (await lines.allTextContents()).slice(before);
    expect(printed[0]).toContain(text);
    return printed.slice(1).join("\n");
  }
}

/** The builder: builder.html */
/**
 * A story with all its folders expanded, whatever was saved in its zip: the tests need to see the entities. Expanding them
 * in the page would be an unsaved change
 */
async function readExpandedStory(file) {
  const zip = await JSZip.loadAsync(fs.readFileSync(storyPath(file)));
  const [entry] = zip.file(/^[^/]+\/story\.json$/);
  const { folderExpansion, ...story } = JSON.parse(await entry.async("string"));
  zip.file(entry.name, JSON.stringify(story));
  return { name: file, mimeType: "application/zip", buffer: await zip.generateAsync({ type: "nodebuffer" }) };
}

class BuilderPage {
  constructor(page) {
    this.page = page;
    this.modal = page.locator("#editModalCanvas");
    this.folders = page.locator("#bwc-editor-folders");
    // shown only if there are changes which are not in a zip
    const unsaved = page.getByRole("group", { name: "Unsaved changes", exact: true });
    this.saveZipButton = unsaved.getByRole("button", { name: "Save to file", exact: true });
    // the panel with the data of the story. Its fields have their values also while it is closed
    this.storyForm = page.locator("#storyModalCanvas");
    this.title = this.storyForm.getByLabel("Title", { exact: true });
    // the messages, e.g. after loading or saving a story. The new ones are under the others
    this.toast = page.getByRole("status", { name: "Notifications", exact: true });
    this.lastToast = this.toast.locator(".toast").last();
    this.editStoryButton = page.getByRole("button", { name: "Edit story", exact: true });
  }

  async open(options) {
    await this.page.goto("/builder.html", options);
    await expect(this.page.getByText("No story loaded")).toBeVisible();
  }

  async menu(name, item) {
    const navbar = this.page.locator("#builderNavbar");
    await navbar.getByRole("button", { name, exact: true }).click();
    await navbar.locator(".dropdown-menu").getByRole("button", { name: item, exact: true }).click();
  }

  async chooseStory(file) {
    const chooser = this.page.waitForEvent("filechooser");
    await this.menu("Story", "Load from .zip");
    await (await chooser).setFiles(file);
  }

  /** Shows the words of the names, which are hidden by default. To be called before the page is opened */
  async showProtectedWords() {
    await this.page.addInitScript(() =>
      localStorage.setItem("aftertaste-preferences", JSON.stringify({ "builder.show-protected-words": true }))
    );
  }

  /** Opens the builder with a bundled story. The options are those of page.goto */
  async start(file, options) {
    await this.open(options);
    await this.chooseStory(await readExpandedStory(file));
    await expect(this.title).not.toHaveValue("");
  }

  async openMap() {
    await this.page.getByRole("tab", { name: "story map" }).click();
  }

  /** Opens the panel with the data of the story, from any tab */
  async openStoryForm() {
    await this.editStoryButton.click();
    await this.waitForModal(this.storyForm);
  }

  /** Saves the panel, which closes it */
  async saveStoryForm() {
    await this.storyForm.getByRole("button", { name: "Save", exact: true }).click();
    await expect(this.storyForm).toBeHidden();
  }

  /** Closes the panel without saving */
  async closeStoryForm() {
    await this.storyForm.getByRole("button", { name: "Close", exact: true }).click();
    await expect(this.storyForm).toBeHidden();
  }

  async setTitle(title) {
    await this.openStoryForm();
    await this.title.fill(title);
    await this.saveStoryForm();
  }

  async openFolders() {
    await this.page.getByRole("tab", { name: "story entity folders" }).click();
  }

  /** The bar of a folder, in the tab of the folders */
  folder(name) {
    return this.folders
      .getByRole("button", { name: `Toggle folder ${name}`, exact: true })
      .and(this.page.locator(".folder-bar"));
  }

  /** Expands a folder, given its name or its bar. It tries again, because the clicks are ignored just after a drag */
  async openFolder(folder) {
    const bar = typeof folder === "string" ? this.folder(folder) : folder;
    await expect(async () => {
      if ((await bar.getAttribute("aria-expanded")) === "false") await bar.locator(".folder-toggle").click();
      await expect(bar).toHaveAttribute("aria-expanded", "true", { timeout: 250 });
    }).toPass({ timeout: 10_000 });
  }

  /** Collapses a folder, given its name or its bar */
  async closeFolder(folder) {
    const bar = typeof folder === "string" ? this.folder(folder) : folder;
    await expect(bar).toHaveAttribute("aria-expanded", "true");
    await bar.locator(".folder-toggle").click();
    await expect(bar).toHaveAttribute("aria-expanded", "false");
  }

  /** Adds a folder to another one, which is expanded. The caller must expect the dialog with the name */
  async addSubfolder(parent, name) {
    await this.folder(parent).getByRole("button", { name: "Folder menu" }).click();
    await this.folder(parent).getByRole("button", { name: "Add subfolder" }).click();
    await expect(this.folder(name)).toBeVisible();
  }

  /** The bar of the entities without a folder, such as the words and the text groups */
  get otherEntities() {
    return this.folders.locator('.folder-bar[aria-label="Toggle other entities folder"]');
  }

  /** The button of an entity in the tab of the folders, if its folder is expanded. See findEntity */
  entity(name, type) {
    return this.findEntity(this.folders, name, type);
  }

  /**
   * The button of an entity, e.g. ("hero") or, for its word, ("hero", "word"). They differ only by their icons. Without a type
   * it is a location, a thing or a character. The two locations of test.zip which have the name of a thing come before it
   */
  findEntity(scope, name, type) {
    const ICONS = {
      location: ["door-open"],
      thing: ["box", "archive"],
      character: ["person-fill", "person-arms-up"],
      word: ["chat-dots"],
      "text-group": ["card-text"],
      variable: ["123"],
      "automatic-variable": ["cpu"],
    };
    const defaultTypes = ["garden", "toolshed"].includes(name) ? ["location"] : ["location", "thing", "character"];
    const icons = (type ? [type] : defaultTypes).flatMap((other) => ICONS[other]);
    return scope
      .getByRole("button", { name, exact: true })
      .filter({ has: this.page.locator(icons.map((icon) => `i.bi-${icon}`).join(", ")) });
  }

  /** Opens the form of an entity, from the tab of the folders */
  async edit(name, type) {
    await this.entity(name, type).click();
    await this.waitForModal();
  }

  /**
   * Opens the form of a new entity, from the tab of the folders: "location", "thing" or "character" in a folder, "word",
   * "text group" or "variable" without it
   */
  async add(type, folder) {
    const bar = folder ? this.folder(folder) : this.otherEntities;
    await bar.getByRole("button", { name: "Folder menu" }).click();
    await bar.getByRole("button", { name: `Add ${type}`, exact: true }).click();
    await this.waitForModal();
  }

  /** Waits for the end of the transition: Bootstrap ignores what closes the modal before it */
  async waitForModal(modal = this.modal) {
    await expect(modal).toHaveClass(/\bshow\b/);
    await expect(modal).not.toHaveClass(/\bshowing\b/);
  }

  /** The card of a status in the form of its entity. A new status has no label yet */
  status(label = "(No label)") {
    return this.modal
      .locator(".border.rounded")
      .filter({ has: this.page.getByRole("heading", { name: label, exact: true, level: 6 }) });
  }

  /** Expands a section of a form, e.g. "Inventory" in the one of a variable. The others close */
  async openSection(name, scope = this.modal) {
    // its name has also the badge of an error, if there is one
    const button = scope.locator(".accordion-button").filter({ hasText: new RegExp(`^\\s*${name}`) });
    // on the title: the compass is in the center of "Directions"
    if ((await button.getAttribute("aria-expanded")) === "false") await button.click({ position: { x: 20, y: 15 } });
    await expect(button).toHaveAttribute("aria-expanded", "true");
    // the end of the transition: Bootstrap ignores the clicks before it
    await expect(scope.locator(".collapsing")).toHaveCount(0);
  }

  /** Expands a status, and one of its sections: "Basic status information", "Consequences", "Possibilities"... */
  async openStatus(label, section = "Basic status information") {
    const status = this.status(label);
    const expand = status.getByRole("button", { name: "Expand status" });
    if (await expand.isVisible()) await expand.click();
    await this.openSection(section, status);
    return status;
  }

  /** Adds a status: a clone of another one, or an empty one, which inherits, if there is no source */
  async addStatus(source) {
    const group = this.modal.getByRole("group", { name: "Add status" });
    await group.locator(".dropdown-toggle").click();
    await group
      .locator(".dropdown-item")
      .getByText(source ? `cloning "${source}"` : 'inheriting from "initial"', { exact: true })
      .click();
    await group.getByRole("button", { name: "Add status", exact: true }).click();
    await expect(this.status()).toBeVisible();
  }

  saveButton(name = "Save") {
    return this.modal.getByRole("button", { name, exact: true });
  }

  /** Saves the form, which closes the modal */
  async save() {
    await this.saveButton().click();
    await expect(this.modal).toBeHidden();
  }

  /** Closes the form without saving */
  async close() {
    await this.modal.getByRole("button", { name: "Close", exact: true }).click();
    await expect(this.modal).toBeHidden();
  }

  /** Checks that nothing was saved in the open story */
  async expectNoChanges() {
    await expect(this.saveZipButton).toBeHidden();
  }

  /** Saves the story, and loads it again from its zip */
  async reload(testInfo) {
    const file = await this.saveZip(testInfo);
    await this.open();
    await this.chooseStory(file);
    await expect(this.title).not.toHaveValue("");
  }

  /** Saves the story, loads it again from its zip, and opens the form of an entity */
  async reopen(name, testInfo, type) {
    await this.reload(testInfo);
    await this.openFolders();
    await this.edit(name, type);
  }

  /** Saves the story, and returns the path of the zip */
  async saveZip(testInfo) {
    const downloading = this.page.waitForEvent("download");
    await this.menu("Story", "Save as...");
    const download = await downloading;
    const file = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(file);
    return file;
  }
}

export const test = base.extend({
  /**
   * The answers to the next dialogs, in order: `dialogs.expect(/message/, answer)`. The answer is
   * true, false or the text for a prompt. A dialog which is not expected, or an expected one which is not shown, makes
   * the test fail
   */
  dialogs: async ({}, use) => {
    const expected = [];
    const unexpected = [];
    await use({
      expect: (message, answer = true) => expected.push({ message, answer }),
      async answer(dialog) {
        const next = expected.shift();
        const isExpected = next?.message.test(dialog.message());
        if (!isExpected) unexpected.push(`${dialog.type()}: ${dialog.message()}`);
        if (!isExpected || next.answer === false) await dialog.dismiss();
        else await dialog.accept(next.answer === true ? undefined : next.answer);
      },
    });
    expect(unexpected, "unexpected dialogs").toEqual([]);
    expect(expected, "dialogs which were not shown").toEqual([]);
  },

  context: async ({ context, dialogs }, use) => {
    const errors = [];
    context.on("weberror", (webError) => errors.push(webError.error().stack));
    context.on("dialog", (dialog) => dialogs.answer(dialog));
    // Live Server reloads the pages when a file changes: not during a test
    await context.routeWebSocket(/\/ws$/, () => {});
    // The file pickers cannot be automated. Without them the page downloads the files, and uses an input
    await context.addInitScript(() => {
      delete window.showSaveFilePicker;
      delete window.showOpenFilePicker;
    });
    if (process.env.COVERAGE) await collectCoverage(context);
    await use(context);
    if (process.env.COVERAGE) for (const page of context.pages()) await saveCoverage(page);
    expect(errors, "errors in the pages").toEqual([]);
  },

  game: async ({ page }, use) => use(new GamePage(page)),
  builder: async ({ page }, use) => use(new BuilderPage(page)),
});

export { expect, GamePage };
