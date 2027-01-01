import { test, expect } from "./fixtures.js";

test("the folders are expanded until the user collapses them", async ({ builder }) => {
  await builder.start("test-consequences.zip");
  await builder.openFolders();
  const others = builder.otherEntities;
  const hero = builder.entity("hero");
  for (const bar of [...["story", "locations", "characters"].map((name) => builder.folder(name)), others])
    await expect(bar).toHaveAttribute("aria-expanded", "true");
  await expect(hero).toBeVisible();

  await builder.closeFolder("characters");
  await expect(hero).toHaveCount(0);
  await builder.closeFolder(others);
  await builder.openFolder("characters");
  await expect(hero).toBeVisible();
});

test("the collapsed folders are saved in the story", async ({ builder }, testInfo) => {
  await builder.start("test-consequences.zip");
  await builder.openFolders();
  const others = builder.otherEntities;
  await builder.closeFolder("characters");
  await builder.closeFolder(others);
  await expect(builder.saveZipButton).toBeVisible();

  await builder.reload(testInfo);
  await builder.openFolders();
  for (const bar of [builder.folder("characters"), others]) await expect(bar).toHaveAttribute("aria-expanded", "false");
  for (const name of ["story", "locations"])
    await expect(builder.folder(name)).toHaveAttribute("aria-expanded", "true");

  await builder.openFolder("characters");
  await builder.reload(testInfo);
  await builder.openFolders();
  await expect(builder.folder("characters")).toHaveAttribute("aria-expanded", "true");
  await expect(others).toHaveAttribute("aria-expanded", "false");
});

test("a folder is deleted with its contents, after a confirmation", async ({ builder, dialogs }, testInfo) => {
  await builder.start("test-consequences.zip");
  await builder.openFolders();
  const deleteFolder = async (name) => {
    await builder.folder(name).getByRole("button", { name: "Folder menu" }).click();
    await builder.folder(name).getByRole("button", { name: "Delete folder", exact: true }).click();
  };
  dialogs.expect(/folder name/, "attic");
  await builder.addSubfolder("story", "attic");
  dialogs.expect(/folder name/, "chest");
  await builder.addSubfolder("attic", "chest");

  dialogs.expect(/"story\/attic" contains 1 subfolder, which/, false);
  await deleteFolder("attic");
  await expect(builder.folder("chest")).toBeVisible();
  // the menu closes, and an empty folder needs no confirmation
  await expect(builder.folders.locator(".dropdown-menu.show")).toHaveCount(0);
  await deleteFolder("chest");
  await expect(builder.folder("chest")).toHaveCount(0);

  await builder.entity("lamp").dragTo(builder.folder("attic"));
  dialogs.expect(/contains 1 thing, which/);
  await deleteFolder("attic");
  await expect(builder.folder("attic")).toHaveCount(0);

  // the main character is there
  dialogs.expect(/contains 2 subfolders, 1 location, 1 character/);
  dialogs.expect(/Failed to delete the folder: .*main character/);
  await deleteFolder("story");
  await expect(builder.folder("characters")).toBeVisible();

  await builder.reload(testInfo);
  await builder.openFolders();
  await expect(builder.folder("story")).toBeVisible();
  await expect(builder.folder("attic")).toHaveCount(0);
  await expect(builder.entity("lamp")).toHaveCount(0);
});

test("a folder is renamed with its contents", async ({ builder, dialogs }, testInfo) => {
  await builder.start("test-consequences.zip");
  await builder.openFolders();
  const renameFolder = async (name) => {
    const bar = builder.folder(name);
    await bar.getByRole("button", { name: "Folder menu" }).click();
    await bar.getByRole("button", { name: "Rename", exact: true }).click();
  };

  // cancelled, unchanged, and names which are not accepted
  dialogs.expect(/new folder name/, false);
  await renameFolder("locations");
  dialogs.expect(/new folder name/, "locations");
  await renameFolder("locations");
  dialogs.expect(/new folder name/, "a/b");
  dialogs.expect(/cannot contain "\/"/);
  await renameFolder("locations");
  dialogs.expect(/new folder name/, "characters");
  dialogs.expect(/"story\/characters" already exists/);
  await renameFolder("locations");
  await expect(builder.folder("locations")).toBeVisible();
  await builder.expectNoChanges();

  await builder.closeFolder("characters");
  dialogs.expect(/new folder name/, " tale ");
  await renameFolder("story");
  const expectRenamed = async () => {
    await expect(builder.folder("tale")).toBeVisible();
    await expect(builder.folder("story")).toHaveCount(0);
    await expect(builder.folder("locations")).toHaveCount(1);
    // the subfolders stay collapsed or expanded
    await expect(builder.folder("characters")).toHaveAttribute("aria-expanded", "false");
    const content = builder.folder("locations").locator("..").locator("> .folder-content");
    await expect(content.getByRole("button")).toHaveText(["start"]);
  };
  await expectRenamed();
  await expect(builder.folders.locator(".dropdown-menu.show")).toHaveCount(0);

  await builder.reload(testInfo);
  await builder.openFolders();
  await expectRenamed();
});

test.describe("search", () => {
  const getInput = (builder) => builder.folders.getByRole("searchbox", { name: "Search in the folders" });
  const getClear = (builder) => builder.folders.getByRole("button", { name: "Clear the search" });
  const badges = (builder) => builder.folders.locator(".btn-entity");

  test.beforeEach(async ({ builder }) => {
    await builder.start("test-consequences.zip");
    await builder.openFolders();
  });

  test("search: only what is found is shown, with its folders", async ({ builder }) => {
    await getInput(builder).fill("LAMP");
    await expect(badges(builder)).toHaveText(["lamp"]);
    await expect(builder.folders.locator(".folder-bar")).toHaveCount(1);
    await expect(builder.otherEntities).toBeVisible();

    await getInput(builder).fill("[C03] happened");
    await expect(badges(builder)).toHaveCount(1);
    await expect(badges(builder)).toHaveAttribute("data-type", "thing");
    await getInput(builder).fill("goblin is dead");
    await expect(badges(builder)).toHaveCount(1);
    await expect(badges(builder)).toHaveAttribute("data-type", "text-group");

    await getInput(builder).fill("no such text");
    await expect(badges(builder)).toHaveCount(0);
    await expect(builder.folders.locator(".folder-bar")).toHaveCount(0);
    await expect(builder.folders).toContainText("Nothing found");
  });

  test("search: the verb of a possibility or of a consequence finds what has it", async ({ builder }) => {
    await getInput(builder).fill("ring");
    await expect(builder.entity("bell")).toBeVisible();

    await builder.start("test.zip");
    await builder.openFolders();
    await getInput(builder).fill("fly");
    for (const name of ["toolshed", "big hammer", "paints", "lazlo"])
      await expect(builder.entity(name)).toBeVisible();
    await expect(builder.entity("pencil")).toHaveCount(0);
  });

  test("search: it can be cleared with its button and with Escape", async ({ builder, page }) => {
    const input = getInput(builder);
    await expect(getClear(builder)).toHaveCount(0);
    for (const clear of [() => getClear(builder).click(), () => page.keyboard.press("Escape")]) {
      await input.fill("lamp");
      await expect(badges(builder)).toHaveCount(1);
      await clear();
      await expect(input).toHaveValue("");
      await expect(input).toBeFocused();
      await expect(builder.entity("hero")).toBeVisible();
      await expect(getClear(builder)).toHaveCount(0);
    }
  });

  test("search: the folders are expanded without changing the story", async ({ builder }, testInfo) => {
    await builder.closeFolder("characters");
    await builder.closeFolder("story");
    await builder.reload(testInfo);
    await builder.openFolders();
    await expect(builder.folder("characters")).toHaveCount(0);

    await getInput(builder).fill("hero");
    await expect(builder.entity("hero")).toBeVisible();
    await expect(builder.folder("locations")).toHaveCount(0);
    // collapsed only until the text changes
    await builder.closeFolder("characters");
    await expect(builder.entity("hero")).toHaveCount(0);
    await getInput(builder).fill("her");
    await expect(builder.entity("hero")).toBeVisible();

    await getClear(builder).click();
    await expect(builder.folder("story")).toHaveAttribute("aria-expanded", "false");
    await expect(builder.folder("characters")).toHaveCount(0);
    await builder.expectNoChanges();
  });

  test("search: a new subfolder and another story end it", async ({ builder, dialogs }, testInfo) => {
    await getInput(builder).fill("hero");
    dialogs.expect(/folder name/, "attic");
    await builder.addSubfolder("characters", "attic");
    await expect(getInput(builder)).toHaveValue("");

    await getInput(builder).fill("hero");
    await expect(badges(builder)).toHaveCount(1);
    await builder.reload(testInfo);
    await builder.openFolders();
    await expect(getInput(builder)).toHaveValue("");
  });

  test("search: the input is on the line of the first folder, and stays visible", async ({ builder, page }) => {
    const middle = async (locator) => {
      const { y, height } = await locator.boundingBox();
      return y + height / 2;
    };
    expect(Math.abs((await middle(getInput(builder))) - (await middle(builder.folder("story"))))).toBeLessThan(4);
    await page.setViewportSize({ width: 1000, height: 300 });
    await page.mouse.move(500, 200);
    await page.mouse.wheel(0, 2000);
    await expect(builder.folder("story")).not.toBeInViewport();
    // the click fails if something covers it
    await getInput(builder).click({ timeout: 2000 });
  });
});

test("a new story has a folder for each type, and others can be added next to them", async ({ builder, dialogs }) => {
  await builder.open();
  await builder.menu("Story", "New story");
  await expect(builder.title).toHaveValue("New Story");
  await builder.openFolders();
  const bars = builder.folders.locator(".folder-tree > .mb-2 > .folder-bar");
  await expect(bars).toHaveText([/characters/, /locations/, /things/, /other entities/]);
  for (const name of ["hero", "start", "can of beer"]) await expect(builder.entity(name)).toBeVisible();

  dialogs.expect(/folder name/, "maps");
  await builder.otherEntities.getByRole("button", { name: "Folder menu" }).click();
  await builder.otherEntities.getByRole("button", { name: "Add folder", exact: true }).click();
  await expect(bars).toHaveText([/characters/, /locations/, /maps/, /things/, /other entities/]);
});

// The folders of the story are "story/locations", with start, and "story/characters", with hero
test.describe("drag and drop", () => {
  test.beforeEach(async ({ builder }) => {
    await builder.start("test-consequences.zip");
    await builder.openFolders();
    await builder.openFolder("story");
  });

  /** The bar of the entities without a folder */
  const others = (builder) => builder.otherEntities;

  /** What is directly in a folder which is expanded, given its bar */
  const content = (bar) => bar.locator("..").locator("> .folder-content");
  const entities = (bar) => content(bar).locator("> .entity-section").getByRole("button");
  const subfolders = (bar) => content(bar).locator("> .mb-2 > .folder-bar");

  const entity = (builder, name) => builder.entity(name);

  /** Drags a folder by the empty part of its bar: its name is a button, which cannot be dragged */
  const dragFolder = (builder, name, target) =>
    builder.folder(name).dragTo(target, { sourcePosition: { x: 600, y: 10 } });

  /** Checks that the folders and their entities are those of the saved story */
  async function expectUnchanged(builder) {
    await builder.openFolder("locations");
    await builder.openFolder("characters");
    await expect(subfolders(builder.folder("story"))).toHaveText([/characters/, /locations/]);
    await expect(entities(builder.folder("locations"))).toHaveText(["start"]);
    await expect(entities(builder.folder("characters"))).toHaveText(["hero"]);
    await expect(builder.folders.locator(".drag-over")).toHaveCount(0);
  }

  test("a thing moves to the folder on which it is dropped", async ({ builder }, testInfo) => {
    await builder.closeFolder("locations");
    await entity(builder, "lamp").dragTo(builder.folder("locations"));
    // the folder was collapsed
    await expect(builder.folder("locations")).toHaveAttribute("aria-expanded", "true");
    await expect(entities(builder.folder("locations"))).toHaveText(["start", "lamp"]);
    await expect(entity(builder, "lamp")).toHaveCount(1);
    await expect(builder.saveZipButton).toBeVisible();

    await builder.reload(testInfo);
    await builder.openFolders();
    await builder.openFolder("story");
    await builder.openFolder("locations");
    await expect(entities(builder.folder("locations"))).toHaveText(["start", "lamp"]);
  });

  test('an entity dropped on "other entities" leaves its folder', async ({ builder }) => {
    await builder.openFolder("characters");
    await entity(builder, "hero").dragTo(others(builder));
    await expect(entities(builder.folder("characters"))).toHaveCount(0);
    await builder.openFolder(others(builder));
    await expect(entities(others(builder)).filter({ has: builder.page.locator("i.bi-person-arms-up"), hasText: "hero" })).toHaveCount(1);
  });

  test("a folder moves with its subfolders and entities", async ({ builder, dialogs }, testInfo) => {
    dialogs.expect(/folder name/, "attic");
    await builder.addSubfolder("locations", "attic");
    await builder.openFolder(others(builder));
    await entity(builder, "lamp").dragTo(builder.folder("attic"));
    await expect(entities(builder.folder("attic"))).toHaveText(["lamp"]);

    await builder.closeFolder("characters");
    await dragFolder(builder, "locations", builder.folder("characters"));
    await expect(builder.folder("characters")).toHaveAttribute("aria-expanded", "true");
    const expectMoved = async () => {
      await expect(subfolders(builder.folder("story"))).toHaveText([/characters/]);
      await expect(entities(builder.folder("characters"))).toHaveText(["hero"]);
      await expect(subfolders(builder.folder("characters"))).toHaveText([/locations/]);
      await builder.openFolder("locations");
      await expect(entities(builder.folder("locations"))).toHaveText(["start"]);
      await expect(subfolders(builder.folder("locations"))).toHaveText([/attic/]);
      await builder.openFolder("attic");
      await expect(entities(builder.folder("attic"))).toHaveText(["lamp"]);
    };
    await expectMoved();

    await builder.reload(testInfo);
    await builder.openFolders();
    await builder.openFolder("story");
    await builder.openFolder("characters");
    await expectMoved();
  });

  test("a folder which moves stays collapsed, with its subfolders", async ({ builder, dialogs }, testInfo) => {
    dialogs.expect(/folder name/, "attic");
    await builder.addSubfolder("locations", "attic");
    await builder.closeFolder("attic");
    await builder.closeFolder("locations");
    await dragFolder(builder, "locations", builder.folder("characters"));
    const expectCollapsed = async () => {
      await expect(subfolders(builder.folder("characters"))).toHaveText([/locations/]);
      await expect(builder.folder("locations")).toHaveAttribute("aria-expanded", "false");
      await builder.openFolder("locations");
      await expect(builder.folder("attic")).toHaveAttribute("aria-expanded", "false");
    };
    await expectCollapsed();
    await builder.closeFolder("locations");

    await builder.reload(testInfo);
    await builder.openFolders();
    await expectCollapsed();
  });

  test("a folder does not move to itself, to its subfolders or to its parent", async ({ builder }) => {
    await dragFolder(builder, "locations", builder.folder("locations"));
    await dragFolder(builder, "story", builder.folder("locations"));
    await dragFolder(builder, "locations", builder.folder("story"));
    await expectUnchanged(builder);
    await builder.expectNoChanges();
  });

  for (const [name, drop] of [
    ["other entities", (builder) => dragFolder(builder, "locations", others(builder))],
    [
      "the background",
      async (builder) => {
        await builder.closeFolder(others(builder));
        const tree = builder.folders.locator(".folder-tree");
        const { height } = await tree.boundingBox();
        await builder.folder("locations").dragTo(tree, {
          sourcePosition: { x: 600, y: 10 },
          targetPosition: { x: 300, y: height - 20 },
        });
      },
    ],
  ])
    test(`a folder dropped on ${name} leaves its parent`, async ({ builder }, testInfo) => {
      await drop(builder);
      const expectMoved = async () => {
        const bars = builder.folders.locator(".folder-tree > .mb-2 > .folder-bar");
        await expect(bars).toHaveText([/locations/, /story/, /other entities/]);
        await expect(subfolders(builder.folder("story"))).toHaveText([/characters/]);
        await expect(entities(builder.folder("locations"))).toHaveText(["start"]);
        await expect(builder.folders.locator(".drag-over")).toHaveCount(0);
      };
      await expectMoved();
      await builder.reload(testInfo);
      await builder.openFolders();
      await expectMoved();
    });

  test("a folder dropped on what is inside another one does not move", async ({ builder }) => {
    await dragFolder(builder, "locations", content(builder.folder("characters")).locator(".section-label"));
    await expectUnchanged(builder);
    await builder.expectNoChanges();
  });

  test("a folder does not leave its parent if there is another one with its name", async ({ builder, dialogs }) => {
    dialogs.expect(/folder name/, "story");
    // not with addSubfolder, which wants only one folder with this name on the page
    await builder.folder("characters").getByRole("button", { name: "Folder menu" }).click();
    await builder.folder("characters").getByRole("button", { name: "Add subfolder" }).click();
    await expect(subfolders(builder.folder("characters"))).toHaveText([/story/]);
    await builder.closeFolder(others(builder));
    dialogs.expect(/"story" already exists/);
    await subfolders(builder.folder("characters")).dragTo(others(builder), { sourcePosition: { x: 600, y: 10 } });
    await expect(subfolders(builder.folder("characters"))).toHaveText([/story/]);
  });

  test("a folder is refused by one which has a subfolder with the same name", async ({ builder, dialogs }) => {
    dialogs.expect(/folder name/, "locations");
    await builder.folder("characters").getByRole("button", { name: "Folder menu" }).click();
    await builder.folder("characters").getByRole("button", { name: "Add subfolder" }).click();
    await expect(subfolders(builder.folder("characters"))).toHaveText([/locations/]);
    // only the folder to move has this name on the page
    await builder.closeFolder("characters");
    await expect(builder.folder("locations")).toHaveCount(1);

    dialogs.expect(/already exists/);
    await dragFolder(builder, "locations", builder.folder("characters"));
    await expect(subfolders(builder.folder("story"))).toHaveText([/characters/, /locations/]);
    await builder.openFolder("locations");
    await expect(entities(builder.folder("locations"))).toHaveText(["start"]);
  });

  test("dragging an entity does not open its form", async ({ builder }) => {
    await builder.openFolder("locations");
    await entity(builder, "start").dragTo(builder.page.locator("#builderNavbar"));
    await expectUnchanged(builder);
    await builder.expectNoChanges();
    await entity(builder, "start").dragTo(builder.folder("characters"));
    await expect(entities(builder.folder("characters"))).toHaveText(["start", "hero"]);
    await expect(builder.modal).toBeHidden();

    // a click still does
    await expect(async () => {
      await entity(builder, "start").click();
      await expect(builder.modal).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await builder.waitForModal();
    await expect(builder.modal.getByLabel("Folder", { exact: true })).toHaveValue("story/characters");
  });
});
