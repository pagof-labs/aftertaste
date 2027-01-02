import { test, expect } from "./fixtures.js";

/** A field of the open form, by its label */
const field = (builder, name) => builder.modal.getByLabel(name, { exact: true });

test.beforeEach(async ({ builder }) => {
  await builder.showProtectedWords();
  await builder.start("test.zip");
  await builder.openFolders();
});

test("the builder notes are in the saved zip", async ({ builder, dialogs }, testInfo) => {
  const NOTES = "To do:\n- a better description";
  const notes = field(builder, "Builder notes");
  const entities = [["garden"], ["pencil"], ["nix"], ["wrench", "word"]];
  for (const entity of entities) {
    await builder.edit(...entity);
    await expect(notes).toHaveValue("");
    await notes.fill("discarded");
    dialogs.expect(/You have unsaved changes/);
    await builder.close();
    await builder.edit(...entity);
    await expect(notes).toHaveValue("");
    await notes.fill(NOTES);
    await builder.saveButton("Save and continue").click();
    await expect(builder.saveButton()).toBeDisabled();
    await expect(notes).toHaveValue(NOTES);
    await builder.close();
  }
  await builder.reload(testInfo);
  await builder.openFolders();
  for (const entity of entities) {
    await builder.edit(...entity);
    await expect(notes).toHaveValue(NOTES);
    await builder.close();
  }
});

test("the builder notes of a protected entity can be edited", async ({ builder }) => {
  const notes = field(builder, "Builder notes");
  await builder.edit("garden");
  await field(builder, "Protected").check();
  await builder.save();
  for (const [name, type, label] of [
    ["pencil", "word", "Text"],
    ["garden", "location", "Unique name"],
  ]) {
    await builder.edit(name, type);
    await expect(field(builder, "Protected")).toBeChecked();
    await expect(builder.modal.getByLabel(label)).toBeDisabled();
    await notes.fill("a note");
    await builder.save();
    await builder.edit(name, type);
    await expect(field(builder, "Protected")).toBeChecked();
    await expect(notes).toHaveValue("a note");
    await builder.close();
  }
});

for (const name of ["garden", "pencil", "nix"]) {
  test(`the statuses of ${name} are closed, and open while the mouse is over them`, async ({ builder }) => {
    const { mouse } = builder.page;
    await builder.edit(name);
    await builder.addStatus("initial");
    await builder.status().getByLabel("Label").fill("other");
    await builder.save();
    await builder.edit(name);
    const status = builder.status("other");
    const sections = status.locator(".accordion-button");
    const title = status.getByRole("heading", { name: "other", exact: true, level: 6 });
    const leave = async () => {
      await mouse.move(0, 0);
      await builder.page.waitForTimeout(600); // more than the delay before closing
    };
    await leave();
    await expect(sections).toHaveCount(0);

    await title.hover();
    await expect(sections.first()).toBeVisible();
    await expect(status.locator('.accordion-button[aria-expanded="true"], .accordion-collapse.show')).toHaveCount(0);
    await leave();
    await expect(sections).toHaveCount(0);

    // an open section keeps it open, also after changing section, until it is closed
    await title.hover();
    await sections.first().click();
    await sections.last().click();
    await expect(status.locator(".collapsing")).toHaveCount(0);
    await leave();
    await expect(status.locator(".accordion-collapse.show")).toHaveCount(1);
    await sections.last().click();
    await expect(status.locator(".accordion-collapse.show, .collapsing")).toHaveCount(0);
    await leave();
    await expect(sections).toHaveCount(0);

    // so does a click on the title, until the next one
    await status.getByRole("button", { name: "Expand status" }).click();
    await leave();
    await expect(sections.first()).toBeVisible();
    await status.getByRole("button", { name: "Collapse status" }).click();
    await expect(sections).toHaveCount(0);
    await builder.close();
  });
}

test("the current status is open by default, also after changing it", async ({ builder }) => {
  const sections = (label) => builder.status(label).locator(".accordion-button");
  const open = async () => {
    await builder.edit("pencil");
    await builder.page.mouse.move(0, 0); // it opens the status which it is over
  };
  await open();
  await expect(sections("initial").first()).toBeVisible();
  await builder.addStatus("initial");
  await builder.status().getByLabel("Label").fill("other");
  await builder.save();

  await open();
  await expect(sections("initial").first()).toBeVisible();
  await expect(sections("other")).toHaveCount(0);
  await builder.modal.locator("#thingStatusId").selectOption({ label: "other" });
  await expect(sections("other").first()).toBeVisible();
  await expect(sections("initial")).toHaveCount(0);
  // the user can close it
  await builder.status("other").getByRole("button", { name: "Collapse status" }).click();
  await builder.page.mouse.move(0, 0);
  await expect(sections("other")).toHaveCount(0);
  await builder.save();

  await open();
  await expect(sections("other").first()).toBeVisible();
  await expect(sections("initial")).toHaveCount(0);
});

test("the words of an entity are listed in its form, and open", async ({ builder }) => {
  const words = (type) => builder.modal.getByRole("group", { name: `Words of this ${type}`, exact: true });
  for (const [name, type, texts] of [
    ["garden", "location", ["garden"]],
    ["nix", "character", ["imp", "nix", "water imp"]],
    ["paints", "thing", ["cans", "cans of paint", "paint", "paints"]],
  ]) {
    await builder.edit(name);
    await expect(words(type).getByRole("button")).toHaveText(texts);
    // it is the last list
    await expect(builder.modal.locator(".flex-wrap[role=group]").last()).toHaveAccessibleName(`Words of this ${type}`);
    await builder.close();
  }
  await builder.edit("pencil");
  await words("thing").getByRole("button", { name: "pencil", exact: true }).click();
  await expect(builder.modal.getByLabel("Text")).toHaveValue("pencil");
  await field(builder, "New synonym").fill("crayon");
  await builder.save();
  await builder.edit("pencil");
  await expect(words("thing").getByRole("button")).toHaveText(["crayon", "pencil"]);
});

test("the name of a thing must be unique, and does not depend on its location", async ({ builder }) => {
  const error = builder.modal.getByText("A thing with this name already exists");
  const words = builder.modal.getByRole("group", { name: "Words of this thing", exact: true });
  await builder.add("thing", "toolshed");
  for (const name of ["pencil", " .Pencil"]) {
    await field(builder, "Unique name").fill(name);
    await expect(error).toBeVisible();
    await expect(builder.saveButton()).toBeDisabled();
  }
  await field(builder, "Unique name").fill("garden gnome");
  await expect(error).toBeHidden();
  await builder.saveButton("Save and continue").click();
  await expect(words.getByRole("button")).toHaveText(["garden gnome"]);
  await field(builder, "Thing location").selectOption("tower");
  await builder.saveButton("Save and continue").click();
  await expect(builder.saveButton()).toBeDisabled();
  await expect(words.getByRole("button")).toHaveText(["garden gnome"]);
});

test("the form cleans the names, and refuses those which exist", async ({ builder }) => {
  const name = field(builder, "Unique name");
  for (const [type, folder, existing] of [
    ["location", "toolshed", "Garden"],
    ["thing", "toolshed", "small hammer"],
    ["character", "characters", "nix"],
  ]) {
    await builder.add(type, folder);
    await name.fill(existing);
    await expect(builder.modal.getByText(`A ${type} with this name already exists: choose another one`)).toBeVisible();
    await expect(builder.saveButton()).toBeDisabled();
    await name.fill(".old  red.barn");
    await builder.saveButton("Save and continue").click();
    await expect(name).toHaveValue("old red barn");
    await expect(builder.saveButton()).toBeDisabled();
    await builder.close();
  }
  // one word for all of them
  await expect(builder.entity("old red barn", "word")).toHaveCount(1);
});

test("the name has the focus only in the form of a new entity", async ({ builder }) => {
  const name = field(builder, "Unique name");
  for (const [type, folder, existing] of [
    ["location", "toolshed", "garden"],
    ["thing", "toolshed", "pencil"],
    ["character", "characters", "nix"],
  ]) {
    // twice, because the second time the form is already in the page
    for (let i = 0; i < 2; i++) {
      await builder.add(type, folder);
      await expect(name).toBeFocused();
      await builder.close();
    }
    await builder.edit(existing);
    await expect(name).toHaveValue(existing);
    await expect(name).not.toBeFocused();
    await builder.close();
  }
  // in place of another entity
  await builder.edit("garden");
  await builder.modal.getByRole("button", { name: "Add thing", exact: true }).click();
  await expect(name).toHaveValue("");
  await expect(name).toBeFocused();
});

test("the defaults of a new entity are not unsaved changes", async ({ builder, dialogs }) => {
  for (const [type, folder] of [
    ["location", "toolshed"],
    ["thing", "toolshed"],
    ["character", "characters"],
  ]) {
    await builder.add(type, folder);
    if (type !== "location") await expect(field(builder, "Visible")).toBeChecked();
    if (type === "thing") {
      await expect(field(builder, "Takeable")).toBeChecked();
      await expect(field(builder, "Thing location").locator("option:checked")).toHaveText("toolshed");
    }
    await builder.close();
    // but what the user changes is
    await builder.add(type, folder);
    if (type === "location") await field(builder, "Unique name").fill("attic");
    else await field(builder, "Visible").uncheck();
    dialogs.expect(/You have unsaved changes/);
    await builder.close();
    // and the defaults are saved
    await builder.add(type, folder);
    await field(builder, "Unique name").fill(`new ${type}`);
    await builder.save();
    await builder.edit(`new ${type}`);
    if (type !== "location") await expect(field(builder, "Visible")).toBeChecked();
    await builder.close();
  }
});

test("a badge marks the current status", async ({ builder }) => {
  const badge = (label) => builder.status(label).getByText("Current", { exact: true });
  for (const [name, id] of [
    ["garden", "#locationStatusId"],
    ["pencil", "#thingStatusId"],
    ["nix", "#characterStatusId"],
  ]) {
    await builder.edit(name);
    await builder.addStatus("initial");
    const status = await builder.openStatus("(No label)");
    await status.getByLabel("Label").fill("other");
    await builder.saveButton("Save and continue").click();
    await expect(builder.saveButton()).toBeDisabled();
    await expect(badge("initial")).toBeVisible();
    await expect(badge("other")).toHaveCount(0);
    // it follows the selection, also before saving
    await builder.modal.locator(id).selectOption({ label: "other" });
    await expect(badge("other")).toBeVisible();
    await expect(badge("initial")).toHaveCount(0);
    await builder.save();
  }
});

test.describe("words", () => {
  /** What a name can be of: "Location", "Thing" or "Character" */
  const nameOf = (builder, label) =>
    builder.modal.getByRole("group", { name: "Name of", exact: true }).getByLabel(label, { exact: true });
  /** The words which have the one of the form as a synonym */
  const names = (builder, title = "This word is a synonym of") =>
    builder.modal.getByRole("group", { name: title, exact: true });
  const removeName = (builder, text) =>
    builder.modal.getByRole("button", { name: `Remove name ${text}`, exact: true });
  const addName = (builder, label) => field(builder, "Add a name").selectOption({ label });

  test("the word of an entity is its name, and can name others too", async ({ builder }, testInfo) => {
    await builder.edit("toolshed", "word");
    for (const [kind, isChecked] of Object.entries({ Location: true, Thing: true, Character: false })) {
      await expect(nameOf(builder, kind)).toBeChecked({ checked: isChecked });
      await expect(nameOf(builder, kind)).toBeDisabled(); // the word is protected
    }
    await field(builder, "Protected").uncheck();
    await expect(nameOf(builder, "Location")).toBeDisabled(); // there is a location with this name
    await nameOf(builder, "Character").check();
    await builder.save();
    await builder.reopen("toolshed", testInfo, "word");
    for (const kind of ["Location", "Thing", "Character"]) await expect(nameOf(builder, kind)).toBeChecked();
    // it can be a synonym too, but it stays a name
    await addName(builder, "tower");
    await expect(names(builder, "This word is also a synonym of")).toHaveText(/tower/);
    await builder.saveButton("Save and continue").click();
    await expect(builder.saveButton()).toBeDisabled();
    for (const kind of ["Location", "Thing", "Character"]) await expect(nameOf(builder, kind)).toBeChecked();
    await builder.close();
    await builder.edit("tower", "word");
    await expect(removeSynonym(builder, "toolshed")).toBeVisible();
  });

  test("a word is created, changed and checked", async ({ builder }) => {
    await builder.add("word");
    await builder.modal.getByLabel("Text").fill("screwdriver");
    await expect(builder.saveButton()).toBeDisabled(); // the type is missing
    await builder.modal.getByLabel("Word type").selectOption({ index: 1 });
    await builder.save();
    await expect(builder.entity("screwdriver", "word")).toBeVisible();

    await builder.edit("screwdriver", "word");
    await builder.modal.getByLabel("Text").fill("wrench");
    await expect(builder.modal.getByText("A word with this text already exists")).toBeVisible();
    await expect(builder.saveButton()).toBeDisabled();
    await builder.modal.getByLabel("Text").fill("spanner");
    await builder.save();
    await expect(builder.entity("spanner", "word")).toBeVisible();
    await expect(builder.entity("screwdriver", "word")).toHaveCount(0);
  });

  test("a word becomes a synonym of others, and then a word of its own, in its form", async ({ builder }) => {
    await builder.add("word");
    await expect(names(builder)).toHaveCount(0); // the type is missing
    await builder.modal.getByLabel("Text").fill("spanner");
    await builder.modal.getByLabel("Word type").selectOption("name");
    await expect(names(builder)).toHaveText(/None/);
    // a new word can have many names at once
    for (const name of ["pencil", "note"]) await addName(builder, name);
    const saveAndContinue = async () => {
      await builder.saveButton("Save and continue").click();
      await expect(builder.saveButton()).toBeDisabled();
      await expect(builder.saveButton("Delete")).toBeVisible();
    };
    await saveAndContinue();
    await expect(names(builder)).toHaveText(/note.*pencil/s);
    await expect(synonyms(builder)).toHaveCount(0);
    for (const name of ["pencil", "note"]) await removeName(builder, name).click();
    await expect(names(builder)).toHaveText(/None/);
    await saveAndContinue();
    await expect(names(builder)).toHaveText(/None/);
    await expect(synonyms(builder)).toHaveText(/None/);
    // what was typed there is discarded, because a synonym cannot have it
    await newSynonym(builder).fill("lost");
    await addName(builder, "pencil");
    await saveAndContinue();
    await removeName(builder, "pencil").click();
    await saveAndContinue();
    await expect(synonyms(builder)).toHaveText(/None/);
    await builder.close();
    await expect(builder.entity("lost", "word")).toHaveCount(0);
    await expect(builder.entity("spanner", "word")).toHaveCount(1);
    for (const name of ["pencil", "note"]) {
      await builder.edit(name, "word");
      await expect(synonyms(builder)).toHaveText(/None/);
      await builder.close();
    }
  });

  test("a verb is a synonym of only one", async ({ builder }) => {
    await builder.add("word");
    await builder.modal.getByLabel("Text").fill("sniff");
    await builder.modal.getByLabel("Word type").selectOption("_1_action");
    const choice = field(builder, "Choose a verb");
    await expect(choice.getByRole("option", { name: "wrench", exact: true, includeHidden: true })).toHaveCount(0); // a name
    await choice.selectOption({ label: "smell" });
    await expect(choice).toHaveCount(0);
    await builder.save();
    await builder.edit("sniff", "word");
    await expect(names(builder)).toHaveText(/smell/);
    await builder.close();
    await builder.edit("read", "word");
    await expect(builder.modal.getByText("A verb which has consequences cannot be a synonym")).toBeVisible();
    await expect(choice).toHaveCount(0);
  });

  test("two names can share a synonym, and the game asks which one", async ({ builder }) => {
    const text = builder.modal.getByLabel("Text");
    const error = builder.modal.getByText("A word with this text already exists");
    const add = async (name) => {
      await builder.add("word");
      await text.fill("gadget");
      await builder.modal.getByLabel("Word type").selectOption("name");
      await addName(builder, name);
      // from the canonical word
      await expect(nameOf(builder, "Thing")).toBeChecked();
    };
    await add("pencil");
    await builder.save();
    await expect(builder.entity("gadget", "word")).toHaveCount(1);

    // the same synonym of the same name is a mistake
    await add("pencil");
    await expect(error).toBeVisible();
    await expect(builder.saveButton()).toBeDisabled();
    await removeName(builder, "pencil").click();
    await addName(builder, "note");
    await expect(error).toBeHidden();
    await builder.save();
    await expect(builder.entity("gadget", "word")).toHaveCount(1);
  });

  const synonyms = (builder) => builder.modal.getByRole("group", { name: "Synonyms of this word", exact: true });
  const newSynonym = (builder) => field(builder, "New synonym");
  const removeSynonym = (builder, text) =>
    synonyms(builder).getByRole("button", { name: `Remove synonym ${text}`, exact: true });

  test("synonyms are created, chosen and removed in the form of the word", async ({ builder }, testInfo) => {
    // the word of a name is protected, but its synonyms can change
    await builder.edit("pencil", "word");
    await expect(synonyms(builder)).toContainText("None");
    await newSynonym(builder).fill("crayon");
    await newSynonym(builder).press("Enter");
    await expect(newSynonym(builder)).toHaveValue("");
    // a word which exists
    await expect(builder.modal.locator('datalist option[value="ruler"]')).toHaveCount(1);
    await newSynonym(builder).fill("ruler");
    await builder.modal.getByRole("button", { name: "Add synonym", exact: true }).click();
    // it is added also if the user saves without pressing Enter
    await newSynonym(builder).fill("chalk");
    await builder.saveButton("Save and continue").click();
    await expect(builder.saveButton()).toBeDisabled();
    for (const text of ["chalk", "crayon", "ruler"]) await expect(removeSynonym(builder, text)).toBeVisible();
    await expect(newSynonym(builder)).toHaveValue("");

    await removeSynonym(builder, "ruler").click();
    await builder.save();
    await expect(builder.entity("ruler", "word")).toHaveCount(1); // the word stays

    await builder.reopen("pencil", testInfo, "word");
    await expect(removeSynonym(builder, "ruler")).toHaveCount(0);
    // the badges open the words, which cannot have synonyms of their own
    await synonyms(builder).getByRole("button", { name: "crayon", exact: true }).click();
    await expect(builder.modal.getByLabel("Text")).toHaveValue("crayon");
    await expect(names(builder)).toHaveText(/pencil/);
    await expect(nameOf(builder, "Thing")).toBeChecked();
    for (const kind of ["Location", "Character"]) {
      await expect(nameOf(builder, kind)).not.toBeChecked();
      await expect(nameOf(builder, kind)).toBeDisabled();
    }
    await expect(synonyms(builder)).toHaveCount(0);
    await expect(newSynonym(builder)).toHaveCount(0);
  });

  test("the words which cannot be synonyms are refused", async ({ builder }) => {
    await builder.edit("smell", "word");
    const refuse = async (text, error) => {
      await newSynonym(builder).fill(text);
      await expect(builder.modal.getByText(error)).toBeVisible();
      await expect(builder.modal.getByRole("button", { name: "Add synonym", exact: true })).toBeDisabled();
    };
    await refuse("smell", "This is the word itself");
    await refuse("take", "it is a reserved word");
    await refuse("get", "it is a reserved word");
    await refuse("wrench", "it is a word of type name");
    await refuse("read", "it has consequences of its own");
    await newSynonym(builder).fill("sniff");
    await newSynonym(builder).press("Enter");
    await refuse("Sniff", "It is already a synonym");
    await newSynonym(builder).fill("");
    // a synonym of a synonym would not work
    await expect(builder.modal.getByText("A verb which has synonyms cannot be a synonym")).toBeVisible();
    await expect(field(builder, "Choose a verb")).toHaveCount(0);
  });

  test("a synonym of two names is added to each of them, and removed from one", async ({ builder }) => {
    for (const name of ["pencil", "note"]) {
      await builder.edit(name, "word");
      await newSynonym(builder).fill("gadget");
      await newSynonym(builder).press("Enter");
      await builder.save();
    }
    await expect(builder.entity("gadget", "word")).toHaveCount(1);
    await builder.edit("pencil", "word");
    await removeSynonym(builder, "gadget").click();
    await builder.save();
    await expect(builder.entity("gadget", "word")).toHaveCount(1);
    await builder.edit("note", "word");
    await expect(removeSynonym(builder, "gadget")).toBeVisible();
  });

  test.describe("a synonym of two names is one word", () => {
    const addSynonym = async (builder, name, synonym) => {
      await builder.edit(name, "word");
      await newSynonym(builder).fill(synonym);
      await newSynonym(builder).press("Enter");
      await builder.save();
    };
    const expectSynonym = async (builder, name, synonym, isSynonym = true) => {
      await builder.edit(name, "word");
      await expect(removeSynonym(builder, synonym)).toHaveCount(isSynonym ? 1 : 0);
      await builder.close();
    };

    test.beforeEach(async ({ builder }) => {
      for (const name of ["pencil", "note"]) await addSynonym(builder, name, "gadget");
    });

    test("its form changes it for all its names", async ({ builder }, testInfo) => {
      await builder.edit("gadget", "word");
      await expect(names(builder)).toHaveText(/note.*pencil/s);
      await builder.modal.getByLabel("Text").fill("gizmo");
      await field(builder, "Builder notes").fill("shared");
      await field(builder, "Add a name").selectOption({ label: "window" });
      await builder.save();
      await expect(builder.entity("gadget", "word")).toHaveCount(0);
      await builder.reopen("gizmo", testInfo, "word");
      await expect(names(builder)).toHaveText(/note.*pencil.*window/s);
      await expect(field(builder, "Builder notes")).toHaveValue("shared");
      await builder.close();
      for (const name of ["note", "pencil", "window"]) await expectSynonym(builder, name, "gizmo");
    });

    test("one of its names is removed", async ({ builder }) => {
      await builder.edit("gadget", "word");
      // the name of the main row, which takes the place of the other one
      await removeName(builder, "pencil").click();
      await builder.saveButton("Save and continue").click();
      await expect(names(builder)).toHaveText(/^\s*note\s*$/);
      await expect(builder.modal.getByLabel("Text")).toHaveValue("gadget");
      await builder.close();
      await expectSynonym(builder, "note", "gadget");
      await expectSynonym(builder, "pencil", "gadget", false);
    });

    test("it is opened from its names, and deleted as a whole", async ({ builder, dialogs }) => {
      for (const name of ["pencil", "note"]) {
        await builder.edit(name, "word");
        await synonyms(builder).getByRole("button", { name: "gadget", exact: true }).click();
        await expect(names(builder)).toHaveText(/note.*pencil/s);
        await builder.close();
      }
      await builder.edit("gadget", "word");
      dialogs.expect(/delete the word "gadget"/);
      await builder.saveButton("Delete").click();
      await expect(builder.modal).toBeHidden();
      await expect(builder.entity("gadget", "word")).toHaveCount(0);
      await expectSynonym(builder, "note", "gadget", false);
    });

    test("it can also be a name by itself", async ({ builder }) => {
      await addSynonym(builder, "pencil", "note");
      await expect(builder.entity("note", "word")).toHaveCount(1);
      await builder.edit("note", "word");
      await expect(names(builder, "This word is also a synonym of")).toHaveText(/pencil/);
      await expect(removeSynonym(builder, "gadget")).toBeVisible();
      await removeName(builder, "pencil").click();
      await builder.save();
      await expect(builder.entity("note", "word")).toHaveCount(1);
      await expectSynonym(builder, "pencil", "note", false);
    });
  });

  test("closing the form discards its changes", async ({ builder, dialogs }) => {
    await builder.edit("wrench", "word");
    await builder.modal.getByLabel("Text").fill("spanner");
    dialogs.expect(/You have unsaved changes/);
    await builder.close();

    await builder.edit("wrench", "word");
    await expect(builder.modal.getByLabel("Text")).toHaveValue("wrench");
    await expect(builder.saveButton()).toBeDisabled();
    await builder.close();

    // the same for a new word
    await builder.add("word");
    await builder.modal.getByLabel("Text").fill("spanner");
    dialogs.expect(/You have unsaved changes/);
    await builder.close();
    await builder.add("word");
    await expect(builder.modal.getByLabel("Text")).toHaveValue("");
  });
});

test.describe("locations", () => {
  test("a new location gets its initial status, and the form stays open", async ({ builder }) => {
    await builder.add("location", "garden");
    await builder.modal.getByLabel("Unique name").fill("cellar");
    await builder.saveButton("Save and continue").click();
    await expect(builder.modal.getByRole("heading", { name: "initial" })).toBeVisible();
    await expect(builder.modal.getByText("You have unsaved changes")).toBeHidden();
    await expect(builder.saveButton()).toBeDisabled();
    await expect(builder.entity("cellar")).toHaveCount(1);
  });

  test("closing a form discards its changes", async ({ builder, dialogs }) => {
    await builder.edit("garden");
    await builder.modal.getByLabel("Unique name").fill("park");
    await expect(builder.modal.getByText("You have unsaved changes")).toBeVisible();
    dialogs.expect(/You have unsaved changes/);
    await builder.close();

    await expect(builder.entity("park")).toHaveCount(0);
    await builder.expectNoChanges();
    await builder.edit("garden");
    await expect(builder.modal.getByLabel("Unique name")).toHaveValue("garden");
  });

  /** The buttons of the things or of the characters which are in the open location */
  const contents = (builder, title) => builder.modal.getByRole("group", { name: `${title} in this location` });

  test("the form lists what is in the location, and opens it", async ({ builder, page }) => {
    await builder.edit("garden");
    await expect(contents(builder, "Things").getByRole("button")).toHaveText([
      "bag",
      "flowers",
      "garden door",
      "glass shard",
      "pencil",
      "toolshed",
    ]);
    await expect(contents(builder, "Characters").getByRole("button")).toHaveText(["nix"]);

    await builder.findEntity(builder.modal, "pencil").click();
    await expect(field(builder, "Unique name")).toHaveValue("pencil");
    await expect(contents(builder, "Things")).toHaveCount(0);
    await expect(builder.saveButton()).toHaveCount(1);
    await expect(builder.saveButton()).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(builder.modal).toBeHidden();

    // the same location again, and then a character
    await builder.edit("garden");
    await expect(field(builder, "Unique name")).toHaveValue("garden");
    await builder.findEntity(builder.modal, "nix").click();
    await expect(field(builder, "Unique name")).toHaveValue("nix");
    await field(builder, "Folder").fill("somewhere");
    await builder.save();
  });

  test("opening what is in the location asks before discarding the changes", async ({ builder, dialogs }) => {
    await builder.edit("garden");
    await field(builder, "Unique name").fill("park");
    dialogs.expect(/You have unsaved changes/, false);
    await builder.findEntity(builder.modal, "pencil").click();
    await expect(field(builder, "Unique name")).toHaveValue("park");

    dialogs.expect(/You have unsaved changes/);
    await builder.findEntity(builder.modal, "pencil").click();
    await expect(field(builder, "Unique name")).toHaveValue("pencil");
    await builder.close();
    await builder.expectNoChanges();
    await builder.edit("garden");
    await expect(field(builder, "Unique name")).toHaveValue("garden");
  });

  test("a new location has no lists until it is saved", async ({ builder }) => {
    await builder.add("location", "garden");
    await expect(contents(builder, "Things")).toHaveCount(0);
    await field(builder, "Unique name").fill("cellar");
    await builder.saveButton("Save and continue").click();
    await expect(contents(builder, "Things")).toContainText("None");
    await expect(contents(builder, "Characters")).toContainText("None");
  });

  test("a status is cloned, saved and deleted", async ({ builder }) => {
    const { modal } = builder;
    await builder.edit("garden");
    await modal.getByRole("button", { name: "Add status" }).click();
    await expect(modal.getByText("Label is required").first()).toBeVisible();
    await expect(builder.saveButton()).toBeDisabled();
    await builder.status().getByLabel("Label").fill("flooded");
    await builder.save();

    await builder.edit("garden");
    const status = modal.getByRole("heading", { name: "flooded" });
    await expect(status).toBeVisible();
    await builder.status("flooded").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(status).toHaveCount(0);
    await builder.save();

    await builder.edit("garden");
    await expect(modal.getByRole("heading", { name: "door.opened" })).toBeVisible();
    await expect(status).toHaveCount(0);
  });
});

test.describe("things", () => {
  test("a new thing gets its initial status, and the form stays open", async ({ builder }) => {
    await builder.add("thing", "toolshed");
    await expect(builder.saveButton()).toBeDisabled();
    await expect(field(builder, "Thing status")).toBeDisabled();
    await field(builder, "Unique name").fill("bucket");
    await field(builder, "Thing location").selectOption("toolshed");
    await builder.saveButton("Save and continue").click();

    await expect(builder.status("initial")).toBeVisible();
    await expect(field(builder, "Thing status").locator("option:checked")).toHaveText("initial");
    await expect(builder.saveButton()).toBeDisabled();
    await expect(builder.entity("bucket")).toHaveCount(1);
    // the word which the player uses
    await expect(builder.entity("bucket", "word")).toHaveCount(1);
  });

  test("the fields are in the saved zip", async ({ builder }, testInfo) => {
    await builder.edit("big hammer");
    const flags = ["Visible", "Takeable", "Droppable", "Plural"];
    const before = {};
    for (const flag of flags) {
      before[flag] = await field(builder, flag).isChecked();
      await field(builder, flag).setChecked(!before[flag]);
    }
    await field(builder, "Unique name").fill("mallet");
    await field(builder, "Thing location").selectOption("garden");
    await field(builder, "Folder").fill("test_can/ambients/garden");
    await builder.save();

    await builder.reopen("mallet", testInfo);
    for (const flag of flags) await expect(field(builder, flag)).toBeChecked({ checked: !before[flag] });
    await expect(field(builder, "Thing location").locator("option:checked")).toHaveText("garden");
    await expect(field(builder, "Folder")).toHaveValue("test_can/ambients/garden");
    await expect(builder.entity("big hammer")).toHaveCount(0);
  });

  test("the article of a thing is automatic, written by the author or missing", async ({ builder }, testInfo) => {
    const article = field(builder, "Article / Quantifier");
    const noArticle = field(builder, "No article");
    const expectList = (text) => expect(builder.modal.locator("#thingArticleHelp")).toHaveText(`In the lists: ${text}`);
    await builder.edit("big hammer");
    await expect(article).toHaveValue("");
    await expectList("a big hammer");
    await field(builder, "Unique name").fill("amulet");
    await expectList("an amulet");
    await field(builder, "Plural").check();
    await expectList("amulet");
    await article.fill(" a pair  of ");
    await expectList("a pair of amulet");
    await builder.save();

    await builder.reopen("amulet", testInfo);
    await expect(article).toHaveValue("a pair of");
    await article.fill("");
    await noArticle.check();
    await expect(article).toBeDisabled();
    await field(builder, "Plural").uncheck();
    await expectList("amulet");
    await builder.save();
    await builder.edit("amulet");
    await expect(noArticle).toBeChecked();
    await expect(article).toHaveValue("");
  });

  test("a thing added to a folder starts with the defaults of the folder", async ({ builder }) => {
    await builder.openFolders();
    const folder = builder.folder("garden");
    await folder.getByRole("button", { name: "Folder menu" }).click();
    await folder.getByRole("button", { name: "Add thing" }).click();
    await builder.waitForModal();

    for (const flag of ["Visible", "Takeable", "Droppable"]) await expect(field(builder, flag)).toBeChecked();
    await expect(field(builder, "Plural")).not.toBeChecked();
    await expect(field(builder, "Thing location").locator("option:checked")).toHaveText("garden");
    await expect(field(builder, "Folder")).toHaveValue(/\/ambients\/garden$/);
    await field(builder, "Unique name").fill("bench");
    await builder.save();
    await builder.openFolder("garden");
    await expect(builder.entity("bench")).toBeVisible();
  });

  test("a status is cloned or added from scratch, with a label of its own", async ({ builder }) => {
    const HAMMER = "A big, sturdy, but clumsy and heavy hammer.";
    await builder.edit("big hammer");
    await builder.addStatus("initial");
    const cloned = builder.status();
    await expect(cloned.getByLabel("Description")).toHaveValue(HAMMER);
    await expect(cloned.getByText("Label is required")).toBeVisible();
    await expect(builder.saveButton()).toBeDisabled();
    await cloned.getByLabel("Label").fill("initial");
    await expect(builder.modal.getByText("Label already used")).toBeVisible();
    await expect(builder.saveButton()).toBeDisabled();
    // the cards are found by their label, which is now the same for two of them
    await builder.modal.locator(".is-invalid").fill("broken");

    await builder.addStatus();
    await expect(builder.status().getByLabel("Description")).toHaveValue("");
    await builder.status().getByLabel("Label").fill("lost");
    await builder.save();

    await builder.edit("big hammer");
    await expect((await builder.openStatus("broken")).getByLabel("Description")).toHaveValue(HAMMER);
    await expect((await builder.openStatus("lost")).getByLabel("Description")).toHaveValue("");
  });

  test("the current status can be changed, and the initial one cannot be renamed or deleted", async ({ builder }) => {
    await builder.edit("big hammer");
    await builder.addStatus("initial");
    await builder.status().getByLabel("Label").fill("broken");
    // it cannot be chosen until it is saved
    const current = field(builder, "Thing status");
    await expect(current.locator("option")).toHaveText(["initial"]);
    await builder.saveButton("Save and continue").click();
    await expect(current.locator("option")).toHaveText(["initial", "broken"]);
    await current.selectOption("broken");
    await builder.save();

    await builder.edit("big hammer");
    await expect(current.locator("option:checked")).toHaveText("broken");
    const initial = await builder.openStatus("initial");
    await expect(initial.getByLabel("Label")).toBeDisabled();
    await expect(initial.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
    await expect(builder.status("broken").getByRole("button", { name: "Delete", exact: true })).toBeVisible();
  });

  test("a possibility is added, changed and deleted", async ({ builder, dialogs }) => {
    const open = async () => {
      await builder.edit("flowers");
      return builder.openStatus("initial", "Possibilities");
    };
    let status = await open();
    const rows = status.locator(".accordion-collapse.show .list-group-item"); // not those of the actions
    await expect(rows).toHaveCount(0);
    await status.getByRole("button", { name: "Add Possibility" }).click();
    await expect(builder.saveButton()).toBeDisabled(); // the action is missing
    await status.getByLabel("Action", { exact: true }).selectOption("smell");
    await status.getByLabel("Possible", { exact: true }).check();
    await status.getByLabel("Feedback").fill("They smell of summer.");
    await status.getByRole("button", { name: "Done" }).click();
    await builder.save();

    status = await open();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("smell");
    await expect(rows.getByText("Possible", { exact: true })).toBeVisible();
    await expect(rows).toContainText("They smell of summer.");
    await rows.getByRole("button", { name: "Edit" }).click();
    await status.getByLabel("Possible", { exact: true }).uncheck();
    await status.getByLabel("Important", { exact: true }).check();
    await status.getByRole("button", { name: "Done" }).click();
    await builder.save();

    status = await open();
    await expect(rows.getByText("Not Possible", { exact: true })).toBeVisible();
    await expect(rows.getByText("Important", { exact: true })).toBeVisible();
    dialogs.expect(/delete this possibility/, false);
    await rows.getByRole("button", { name: "Delete" }).click();
    await expect(rows).toHaveCount(1);
    dialogs.expect(/delete this possibility/, true);
    await rows.getByRole("button", { name: "Delete" }).click();
    await expect(rows).toHaveCount(0);
    await builder.save();

    await open();
    await expect(rows).toHaveCount(0);
  });
});

test.describe("characters", () => {
  test("a new character gets its initial status and its inventory", async ({ builder }) => {
    await builder.add("character", "characters");
    await field(builder, "Unique name").fill("gardener");
    await field(builder, "Character location").selectOption("garden");
    await builder.saveButton("Save and continue").click();

    await expect(builder.status("initial")).toBeVisible();
    await expect(field(builder, "Character status").locator("option:checked")).toHaveText("initial");
    const inventory = field(builder, "Character inventory");
    await expect(inventory.locator("option:checked")).toHaveText("gardener inventory");
    await expect(inventory).toBeDisabled();
    await expect(builder.saveButton()).toBeDisabled();
    await expect(builder.entity("gardener")).toHaveCount(1);
  });

  test("the fields of the character and of its status are in the saved zip", async ({ builder }, testInfo) => {
    const TEXTS = {
      "Name in location descriptions": "A sleepy imp",
      "Name in replies": "the sleepy imp",
      Brief: "The imp is asleep.",
      Description: "It snores.\nBubbles come out of its nose.",
    };
    await builder.edit("nix");
    const visible = await field(builder, "Visible").isChecked();
    await field(builder, "Visible").setChecked(!visible);
    await field(builder, "Character location").selectOption("tower");
    await field(builder, "Folder").fill("test_can/ambients/tower");
    await builder.addStatus();
    // the card is found by its label, which is filled last
    for (const [name, text] of Object.entries(TEXTS))
      await builder.status().getByLabel(name, { exact: true }).fill(text);
    await builder.status().getByLabel("Transition").selectOption("you drank the night away");
    await builder.status().getByLabel("Finale").selectOption("the tower finale");
    await builder.status().getByLabel("Label").fill("asleep");
    await builder.save();

    await builder.reopen("nix", testInfo);
    await expect(field(builder, "Visible")).toBeChecked({ checked: !visible });
    await expect(field(builder, "Character location").locator("option:checked")).toHaveText("tower");
    await expect(field(builder, "Folder")).toHaveValue("test_can/ambients/tower");
    const status = await builder.openStatus("asleep");
    for (const [name, text] of Object.entries(TEXTS)) {
      await expect(status.getByLabel(name, { exact: true })).toHaveValue(text);
    }
    await expect(status.getByLabel("Transition").locator("option:checked")).toHaveText("you drank the night away");
    await expect(status.getByLabel("Finale").locator("option:checked")).toHaveText("the tower finale");
  });

  test("the main character is still the main one when it is renamed", async ({ builder }) => {
    const badge = builder.modal.getByText("Main Character", { exact: true });
    await builder.edit("nix");
    await expect(badge).toBeHidden();
    await builder.close();

    await builder.edit("lazlo");
    await expect(badge).toBeVisible();
    await field(builder, "Unique name").fill("otto");
    await builder.saveButton("Save and continue").click();
    await expect(builder.saveButton()).toBeDisabled();
    await expect(badge).toBeVisible();
    await expect(field(builder, "Character inventory").locator("option:checked")).toHaveText("otto inventory");
    await builder.close();

    await expect(builder.page.locator("#mainCharacter")).toHaveValue("otto");
  });
});

test.describe("text groups", () => {
  // the fields of the texts in the form, in order
  const texts = (builder) => builder.modal.getByRole("textbox", { name: "Text", exact: true });
  const expectTexts = (builder, contents) =>
    expect.poll(() => texts(builder).evaluateAll((fields) => fields.map(({ value }) => value))).toEqual(contents);
  const addText = async (builder, content) => {
    const count = await texts(builder).count();
    await builder.modal.getByRole("button", { name: "Add Text" }).click();
    await expect(texts(builder)).toHaveCount(count + 1);
    await texts(builder).last().fill(content);
  };
  const deleteText = (builder, index) =>
    builder.modal.locator(".offcanvas-body").getByRole("button", { name: "Delete", exact: true }).nth(index).click();

  /** Creates a group with these texts, and opens it again */
  const createGroup = async (builder, name, contents) => {
    await builder.add("text group");
    await builder.modal.getByLabel("Unique name").fill(name);
    for (const content of contents) await addText(builder, content);
    await builder.save();
    await builder.edit(name, "text-group");
  };

  test("a new group is saved with its texts, in order", async ({ builder }, testInfo) => {
    await createGroup(builder, "the storm", ["Clouds gather.", "Rain falls."]);
    await expectTexts(builder, ["Clouds gather.", "Rain falls."]);
    await builder.close();

    await builder.reopen("the storm", testInfo, "text-group");
    await expectTexts(builder, ["Clouds gather.", "Rain falls."]);
  });

  test("the texts added to a saved group keep their own contents", async ({ builder }) => {
    await createGroup(builder, "the storm", ["Clouds gather."]);
    await addText(builder, "Rain falls.");
    await addText(builder, "Thunder!");
    await texts(builder).nth(1).fill("It rains.");
    await expectTexts(builder, ["Clouds gather.", "It rains.", "Thunder!"]);

    await builder.saveButton("Save and continue").click();
    await expect(builder.saveButton()).toBeDisabled();
    await expectTexts(builder, ["Clouds gather.", "It rains.", "Thunder!"]);
  });

  test("deleting a text leaves the others, in order", async ({ builder }) => {
    await createGroup(builder, "the storm", ["Clouds gather.", "Rain falls.", "Thunder!"]);
    await addText(builder, "Silence.");
    await addText(builder, "The sun is back.");
    await deleteText(builder, 3); // a new one
    await expectTexts(builder, ["Clouds gather.", "Rain falls.", "Thunder!", "The sun is back."]);
    await deleteText(builder, 0); // a saved one
    await expectTexts(builder, ["Rain falls.", "Thunder!", "The sun is back."]);
    await builder.save();

    await builder.edit("the storm", "text-group");
    await expectTexts(builder, ["Rain falls.", "Thunder!", "The sun is back."]);
  });

  test("a group needs a name", async ({ builder }) => {
    await builder.edit("the awakening", "text-group");
    await builder.modal.getByLabel("Unique name").fill(" ");
    await expect(builder.modal.getByText("Name is required")).toBeVisible();
    await expect(builder.saveButton()).toBeDisabled();
  });

  test("closing the form discards its changes", async ({ builder, dialogs }) => {
    await createGroup(builder, "the storm", ["Clouds gather."]);
    await builder.modal.getByLabel("Unique name").fill("the calm");
    await texts(builder).first().fill("Nothing happens.");
    await addText(builder, "Rain falls.");
    dialogs.expect(/You have unsaved changes/);
    await builder.close();

    await builder.edit("the storm", "text-group");
    await expect(builder.modal.getByLabel("Unique name")).toHaveValue("the storm");
    await expectTexts(builder, ["Clouds gather."]);
    await expect(builder.saveButton()).toBeDisabled();
    await builder.close();

    // the same for a new group
    await builder.add("text group");
    await builder.modal.getByLabel("Unique name").fill("the calm");
    await addText(builder, "Nothing happens.");
    dialogs.expect(/You have unsaved changes/);
    await builder.close();
    await builder.add("text group");
    await expect(builder.modal.getByLabel("Unique name")).toHaveValue("");
    await expect(texts(builder)).toHaveCount(0);
  });
});

test.describe("delete button of the forms", () => {
  const deleteButton = (builder) => builder.modal.locator(".offcanvas-header").getByRole("button", { name: "Delete" });

  test("an entity is deleted after a confirmation", async ({ builder, dialogs }) => {
    await builder.start("test-consequences.zip");
    await builder.openFolders();
    await builder.edit("lamp");
    dialogs.expect(/delete the thing "lamp"\?[^]*if present:\n- statuses\n- possibilities\n- consequences/, false);
    await deleteButton(builder).click();
    await expect(builder.modal).toBeVisible();
    await builder.expectNoChanges();

    dialogs.expect(/delete the thing "lamp"/);
    await deleteButton(builder).click();
    await expect(builder.modal).toBeHidden();
    await expect(builder.entity("lamp")).toHaveCount(0);
    await expect(builder.saveZipButton).toBeVisible();
  });

  test("the main character is not deleted, and the form stays open", async ({ builder, dialogs }) => {
    await builder.start("test-consequences.zip");
    await builder.openFolders();
    await builder.edit("hero");
    dialogs.expect(/delete the character "hero"/);
    dialogs.expect(/is the main character/);
    await deleteButton(builder).click();
    await expect(deleteButton(builder)).toBeEnabled();
    await expect(builder.modal).toBeVisible();
  });

  test("drafts have no delete button, and protected entities cannot be deleted", async ({ builder }) => {
    await builder.start("test-consequences.zip");
    await builder.openFolders();
    await builder.add("text group");
    await expect(builder.saveButton()).toBeVisible();
    await expect(deleteButton(builder)).toHaveCount(0);
    await builder.close();
    // the word of a thing
    await builder.edit("lamp", "word");
    await expect(deleteButton(builder)).toBeDisabled();
  });
});

test.describe("closing a form with unsaved changes", () => {
  const ways = {
    "the close button": (builder) => builder.modal.getByRole("button", { name: "Close", exact: true }).click(),
    Escape: (builder) => builder.page.keyboard.press("Escape"),
    "a click outside": (builder) => builder.page.mouse.click(20, 500),
  };
  for (const [name, close] of Object.entries(ways)) {
    test(`${name} asks for a confirmation`, async ({ builder, dialogs }) => {
      await builder.edit("garden");
      // without changes it does not ask
      await close(builder);
      await expect(builder.modal).toBeHidden();

      await builder.edit("garden");
      await field(builder, "Unique name").fill("park");
      dialogs.expect(/You have unsaved changes/, false);
      await close(builder);
      await expect(builder.modal).toHaveClass(/\bshow\b/);
      await expect(field(builder, "Unique name")).toHaveValue("park");

      dialogs.expect(/You have unsaved changes/);
      await close(builder);
      await expect(builder.modal).toBeHidden();
      await builder.expectNoChanges();
    });
  }

  test("deleting the entity asks only once", async ({ builder, dialogs }) => {
    await builder.edit("flowers");
    await field(builder, "Unique name").fill("roses");
    dialogs.expect(/delete the thing/);
    await builder.modal.locator(".offcanvas-header").getByRole("button", { name: "Delete" }).click();
    await expect(builder.modal).toBeHidden();
    await expect(builder.entity("flowers")).toHaveCount(0);
  });
});

test.describe("the entities related to the one of the form", () => {
  const links = (builder, label) => builder.modal.getByRole("group", { name: label, exact: true });
  const uniqueName = (builder) => field(builder, "Unique name");

  test("a thing shows its location, also when another one is selected", async ({ builder, dialogs }) => {
    await builder.edit("pencil");
    const location = links(builder, "Location of this thing");
    await expect(location.getByRole("button")).toHaveText(["garden"]);
    await field(builder, "Thing location").selectOption("tower");
    await expect(location.getByRole("button")).toHaveText(["tower"]);

    dialogs.expect(/You have unsaved changes/, false);
    await location.getByRole("button").click();
    await expect(uniqueName(builder)).toHaveValue("pencil");
    dialogs.expect(/You have unsaved changes/);
    await location.getByRole("button").click();
    await expect(uniqueName(builder)).toHaveValue("tower");
    await builder.close();
    await builder.expectNoChanges();
  });

  test("a character shows its location, inventory and memory", async ({ builder }) => {
    await builder.start("test-consequences.zip");
    await builder.openFolders();
    await builder.edit("goblin");
    await expect(links(builder, "Location of this character").getByRole("button")).toHaveText(["start"]);
    await expect(links(builder, "Things in the inventory")).toContainText("Empty");
    await links(builder, "Texts in the memory").getByRole("button", { name: "transition" }).click();

    // the form of a text group is narrower, and the modal stays open
    await expect(builder.modal.getByLabel("Unique name")).toHaveValue("transition");
    await expect(builder.modal).toHaveClass(/\bshow\b/);
    await expect(builder.modal).toHaveClass(/\blg\b/);
    await expect(builder.modal).not.toHaveClass(/\bxl\b/);
    await builder.close();

    await builder.edit("hero");
    await expect(links(builder, "Texts in the memory")).toContainText("Empty");
    await links(builder, "Things in the inventory").getByRole("button", { name: "amulet" }).click();
    await expect(uniqueName(builder)).toHaveValue("amulet");

    // an inventory is narrow, but not what is opened from there
    await links(builder, "Location of this thing").getByRole("button").click();
    await expect(uniqueName(builder)).toHaveValue("hero inventory");
    await expect(builder.modal).toHaveClass(/\bsm\b/);
    await expect(links(builder, "Characters in this location")).toHaveCount(0);
    await links(builder, "Things in this location").getByRole("button", { name: "amulet" }).click();
    await expect(uniqueName(builder)).toHaveValue("amulet");
    await expect(builder.modal).toHaveClass(/\bxl\b/);
    await expect(builder.modal).not.toHaveClass(/\bsm\b/);
  });

  const add = (builder, type) => builder.modal.getByRole("button", { name: `Add ${type}`, exact: true });

  test("things and characters are added to a location", async ({ builder, dialogs }) => {
    await builder.edit("tower");
    await field(builder, "Folder").fill("changed");
    dialogs.expect(/You have unsaved changes/, false);
    await add(builder, "thing").click();
    await expect(uniqueName(builder)).toHaveValue("tower");
    dialogs.expect(/You have unsaved changes/);
    await add(builder, "thing").click();
    await expect(uniqueName(builder)).toHaveValue("");
    await expect(field(builder, "Thing location").locator("option:checked")).toHaveText("tower");
    for (const name of ["Visible", "Takeable", "Droppable"]) await expect(field(builder, name)).toBeChecked();
    await uniqueName(builder).fill("telescope");
    await builder.save();

    await builder.edit("tower");
    await expect(links(builder, "Things in this location").getByRole("button", { name: "telescope" })).toBeVisible();
    await add(builder, "character").click();
    await expect(field(builder, "Character location").locator("option:checked")).toHaveText("tower");
    await expect(field(builder, "Visible")).toBeChecked();
    await uniqueName(builder).fill("wizard");
    await builder.save();
    await builder.edit("tower");
    await expect(links(builder, "Characters in this location").getByRole("button", { name: "wizard" })).toBeVisible();
  });

  test("things are added to the inventory of a character", async ({ builder }) => {
    await builder.start("test-consequences.zip");
    await builder.openFolders();
    await builder.edit("goblin");
    await expect(add(builder, "character")).toHaveCount(0);
    await add(builder, "thing").click();
    await expect(field(builder, "Thing location").locator("option:checked")).toHaveText("goblin inventory");
    // nothing to lose until something is typed
    await builder.close();
    await builder.edit("goblin");
    await add(builder, "thing").click();
    await uniqueName(builder).fill("spoon");
    await builder.save();
    await builder.edit("goblin");
    await links(builder, "Things in the inventory").getByRole("button", { name: "spoon" }).click();
    // an inventory can contain only things
    await links(builder, "Location of this thing").getByRole("button").click();
    await expect(add(builder, "thing")).toBeVisible();
    await expect(add(builder, "character")).toHaveCount(0);
  });
});

test("direction feedback: enabled without a location or with a verb, otherwise empty and disabled", async ({ builder }, testInfo) => {
  await builder.start("test.zip");
  await builder.openFolders();
  await builder.edit("garden");
  const open = async () => (await builder.openStatus("initial", "Directions")).locator(".accordion-collapse.show");
  let form = await open();
  const field = (name) => form.locator(`#direction${name}_U`);

  await field("Feedback").fill("Only the sky.");
  await field("Location").selectOption({ label: "tower" });
  await expect(field("Feedback")).toBeDisabled();
  await expect(field("Feedback")).toHaveValue("");
  await field("Verb").selectOption({ label: "go" });
  await expect(field("Feedback")).toBeDisabled();
  await field("Verb").selectOption({ label: "fly" });
  await field("Feedback").fill("It is too high.");
  await builder.save();

  await builder.reopen("garden", testInfo);
  form = await open();
  await expect(field("Feedback")).toHaveValue("It is too high.");
  await field("Verb").selectOption("");
  await expect(field("Feedback")).toBeDisabled();
  await expect(field("Feedback")).toHaveValue("");
});
