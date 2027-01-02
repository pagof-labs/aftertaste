// The things which contain others. Some tests change the story before it is loaded
import fs from "node:fs";
import JSZip from "jszip";
import { test, expect, storyPath, GamePage } from "./fixtures.js";

/** test-map.zip with a chest in the hall, and a coin in the chest. The hidden location even has a position on the map */
async function readStoryWithChest(change) {
  const zip = await JSZip.loadAsync(fs.readFileSync(storyPath("test-map.zip")));
  const [entry] = zip.file(/^[^/]+\/story\.json$/);
  const story = JSON.parse(await entry.async("string"));
  const { Location, Thing, ThingStatus } = story.db.tables;
  const add = (table, row) => {
    const id = ++table.sequences.id;
    table.by.id[id] = { ...row, id };
    return id;
  };
  const folder = "story/locations";
  const { id: hallId } = Object.values(Location.by.id).find(({ name }) => name === "hall");
  const ContentsId = add(Location, { name: "chest contents", folder, protected: true, StatusId: null });
  const addThing = (row) => {
    const id = add(Thing, { ...row, folder, visible: true, takeable: true, droppable: true });
    Thing.by.id[id].StatusId = add(ThingStatus, { ThingId: id, label: "initial", description: "" });
  };
  addThing({ name: "chest", LocationId: hallId, container: "in", ContentsId });
  addThing({ name: "coin", LocationId: ContentsId });
  story.locationPositions[ContentsId] = { x: 0, y: 9, layer: 0 };
  change?.(story.db.tables, add);
  zip.file(entry.name, JSON.stringify(story));
  return { name: "chest.zip", mimeType: "application/zip", buffer: await zip.generateAsync({ type: "nodebuffer" }) };
}

const load = async (builder, change) => {
  await builder.open();
  await builder.chooseStory(await readStoryWithChest(change));
  await expect(builder.title).not.toHaveValue("");
};

test("the location with the contents of a thing is not in the map, in the lists and in the exits", async ({
  builder,
  page,
}) => {
  await load(builder);
  await builder.openFolders();
  await expect(builder.entity("chest", "thing")).toBeVisible();
  await expect(builder.entity("chest contents")).toHaveCount(0);

  await builder.edit("hall");
  const status = await builder.openStatus("initial", "Directions");
  await expect(status.locator("option", { hasText: /^garden$/ }).first()).toBeAttached();
  await expect(status.locator("option", { hasText: "chest contents" })).toHaveCount(0);
  await builder.close();

  await builder.openMap();
  const names = page.locator(".svelte-flow__node .location-name button");
  await expect(names.filter({ hasText: /^hall$/ })).toBeVisible();
  await expect(names.filter({ hasText: "chest contents" })).toHaveCount(0);
});

test("in the list of the things on the map, the badges of the containers and of the characters contain others", async ({
  builder,
  page,
}) => {
  await load(builder, ({ Thing, Character, Location }) => {
    const hero = Object.values(Character.by.id).find(({ name }) => name === "hero");
    const coin = Object.values(Thing.by.id).find(({ name }) => name === "coin");
    const hall = Object.values(Location.by.id).find(({ name }) => name === "hall");
    const id = ++Thing.sequences.id;
    Thing.by.id[id] = { ...coin, id, name: "lamp", LocationId: hero.InventoryId };
    const bagId = ++Thing.sequences.id;
    const contentsId = ++Location.sequences.id;
    Location.by.id[contentsId] = { ...Location.by.id[coin.LocationId], id: contentsId, name: "bag contents" };
    Thing.by.id[bagId] = { ...coin, id: bagId, name: "bag", container: "in", ContentsId: contentsId };
    const ringId = ++Thing.sequences.id;
    Thing.by.id[ringId] = { ...coin, id: ringId, name: "ring", LocationId: contentsId };
    hero.LocationId = hall.id;
  });
  await builder.openMap();
  const box = page.locator(".svelte-flow__node").filter({ has: page.locator('.location-name button:text-is("hall")') });
  await box.getByRole("button", { name: "Things", exact: true }).click();
  const list = page.getByRole("dialog", { name: "Things in hall" });
  const getGroup = (name) => list.getByRole("group", { name, exact: true });
  const chest = getGroup("chest");
  await expect(chest.getByRole("button")).toHaveText(["chest", "bag", "ring", "coin"]);
  await expect(chest.getByRole("group", { name: "bag" }).getByRole("button")).toHaveText(["bag", "ring"]);
  await expect(getGroup("hero").getByRole("button")).toHaveText(["hero", "lamp"]);
  await expect(list.getByRole("button")).toHaveCount(6);
  await chest.getByRole("button", { name: "coin", exact: true }).click();
  await builder.waitForModal();
  await expect(builder.modal.getByLabel("Unique name")).toHaveValue("coin");
});

test("the preference of the inventories also shows the contents, with only the name and the things", async ({
  builder,
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("aftertaste-preferences", JSON.stringify({ "builder.show-inventory-locations": true })),
  );
  await load(builder);
  await builder.openFolders();
  await builder.edit("chest contents");
  await expect(builder.modal.getByRole("heading", { name: "Location (contents)" })).toBeVisible();
  await expect(builder.findEntity(builder.modal, "coin", "thing")).toBeVisible();
  await expect(builder.modal.getByRole("group", { name: "Add status" })).toHaveCount(0);
});

test("saving the form of a container keeps its contents", async ({ builder }, testInfo) => {
  await load(builder);
  await builder.openFolders();
  await builder.edit("chest");
  await builder.modal.getByLabel("Unique name", { exact: true }).fill("box");
  await builder.save();
  const zip = await JSZip.loadAsync(fs.readFileSync(await builder.saveZip(testInfo)));
  const { tables } = JSON.parse(await zip.file(/story\.json$/)[0].async("string")).db;
  const find = (table, name) => Object.values(tables[table].by.id).find((row) => row.name === name);
  const contents = find("Location", "box contents");
  expect(find("Thing", "box")).toMatchObject({ container: "in", ContentsId: contents.id });
  expect(find("Thing", "coin").LocationId).toBe(contents.id);
});

const field = (scope, name) => scope.getByLabel(name, { exact: true });

/** The names in a list of related entities of the form */
const linked = (builder, label) => builder.modal.getByRole("group", { name: label, exact: true }).getByRole("button");

test("a thing becomes a container, and gets its contents from its form", async ({ builder }, testInfo) => {
  await builder.start("test-map.zip");
  await builder.openFolders();
  await builder.add("thing", "locations");
  await field(builder.modal, "Unique name").fill("chest");
  await field(builder.modal, "Container").selectOption("Things go in it");
  // what it contains can be added only after it is saved
  await expect(linked(builder, "Contents of this thing")).toHaveCount(0);
  await builder.saveButton("Save and continue").click();
  await expect(builder.modal.getByText("Empty", { exact: true })).toBeVisible();

  await builder.modal.getByRole("button", { name: "Add thing" }).click();
  await field(builder.modal, "Unique name").fill("lamp");
  await expect(field(builder.modal, "Thing location").locator("option:checked")).toHaveText("chest contents");
  await builder.saveButton("Save and continue").click();
  await expect(linked(builder, "Container of this thing")).toHaveText("chest");
  await linked(builder, "Container of this thing").click();
  await expect(linked(builder, "Contents of this thing")).toHaveText("lamp");
  // it is not empty, and cannot be inside itself
  await expect(field(builder.modal, "Container").locator("option").first()).toBeDisabled();
  await expect(field(builder.modal, "Thing location").locator("option", { hasText: "chest contents" })).toHaveCount(0);
  await field(builder.modal, "Container").selectOption("Things go on it");
  await builder.save();

  await builder.reopen("chest", testInfo);
  await expect(field(builder.modal, "Container")).toHaveValue("on");
  await expect(linked(builder, "Contents of this thing")).toHaveText("lamp");
});

test("the containers have their own icon", async ({ builder, page }) => {
  const expectIcon = async (scope, icon) => {
    await expect(scope.locator("i.bi")).toHaveCount(1);
    await expect(scope.locator(`i.bi-${icon}`)).toBeVisible();
  };
  const title = builder.modal.locator("#editModalCanvasLabel").first();
  await load(builder);
  await builder.openFolders();
  await expectIcon(builder.entity("chest"), "archive");
  await expectIcon(builder.entity("coin"), "box");
  await builder.edit("chest");
  await expectIcon(title, "archive");
  await expectIcon(linked(builder, "Contents of this thing"), "box");
  await builder.close();

  await builder.edit("coin");
  await expectIcon(title, "box");
  await field(builder.modal, "Container").selectOption("Things go on it");
  await builder.saveButton("Save and continue").click();
  await expectIcon(title, "archive");
  await builder.close();
  await expectIcon(builder.entity("coin"), "archive");

  await builder.openMap();
  const hall = page.locator(".svelte-flow__node").filter({ has: page.locator('.location-name button:text-is("hall")') });
  await hall.getByRole("button", { name: "Things", exact: true }).click();
  const list = page.getByRole("dialog", { name: "Things in hall" });
  await expectIcon(list.getByRole("button", { name: "chest", exact: true }), "archive");
});

test("the statuses say what the player can do with the contents", async ({ builder }, testInfo) => {
  await load(builder);
  await builder.openFolders();
  await builder.edit("coin");
  await expect(field(await builder.openStatus("initial"), "Contents")).toHaveCount(0);
  await builder.close();

  await builder.edit("chest");
  const initial = field(await builder.openStatus("initial"), "Contents");
  await expect(initial).toHaveValue("reachable");
  await initial.selectOption("Hidden");
  await builder.addStatus();
  await field(builder.status(), "Label").fill("open");
  const open = field(builder.status("open"), "Contents");
  // it follows the unsaved value of the initial status
  await expect(open.locator("option:checked")).toHaveText("Inherited: hidden");
  await open.selectOption("Reachable");
  // the other fields do not change it
  await field(builder.status("open"), "Description").fill("An open chest.");
  await field(builder.modal, "Container").selectOption("Things go on it");
  await expect(open).toHaveCount(0);
  await field(builder.modal, "Container").selectOption("Things go in it");
  await builder.save();

  await builder.reopen("chest", testInfo);
  await expect(field(await builder.openStatus("initial"), "Contents")).toHaveValue("hidden");
  await expect(field(await builder.openStatus("open"), "Contents")).toHaveValue("reachable");
});

test("choosing the value which a status already has is not a change", async ({ builder }) => {
  await load(builder);
  await builder.openFolders();
  await builder.edit("chest");
  const contents = field(await builder.openStatus("initial"), "Contents");
  await contents.selectOption("Visible, but not reachable");
  await expect(builder.saveButton()).toBeEnabled();
  await contents.selectOption("Reachable");
  await expect(builder.saveButton()).toBeDisabled();
});

test("only the things can be moved in a container, and not in themselves", async ({ builder }) => {
  await load(builder);
  await builder.openFolders();
  await builder.edit("hero", "character");
  await expect(field(builder.modal, "Character location").locator("option", { hasText: /^hall$/ })).toHaveCount(1);
  await expect(field(builder.modal, "Character location").locator("option", { hasText: "chest contents" })).toHaveCount(
    0,
  );
  await builder.close();

  for (const [name, count] of [
    ["coin", 1],
    ["chest", 0],
  ]) {
    await builder.edit(name);
    const status = await builder.openStatus("initial", "Consequences");
    await status.getByRole("button", { name: "Add Consequence", exact: true }).click();
    await field(status, "Action").selectOption({ index: 1 });
    await field(status, "Target").selectOption({ label: "this" });
    await expect(field(status, "Moves to").locator("option", { hasText: /^hall$/ })).toHaveCount(1);
    await expect(field(status, "Moves to").locator("option", { hasText: "chest contents" })).toHaveCount(count);
    await status.getByRole("button", { name: "Cancel", exact: true }).click();
    await builder.close();
  }
});

test("the form warns if the story uses the word of the containers for something else", async ({ builder }) => {
  await load(builder, ({ Word }, add) => {
    for (const { id, text } of Object.values(Word.by.id)) if (text === "put") delete Word.by.id[id];
    const id = add(Word, { text: "put", type: "_1_action" });
    Word.by.id[id].CanonicalId = id;
  });
  await builder.openFolders();
  await builder.edit("chest");
  await expect(builder.modal.getByText(/the player cannot type "put lamp in chest"/)).toBeVisible();
  await field(builder.modal, "Container").selectOption("Things go on it");
  await expect(builder.modal.getByText(/the player cannot type "put lamp on chest"/)).toBeVisible();
  await field(builder.modal, "Container").selectOption("Things go in it");
  await builder.close();
  await builder.edit("coin");
  await expect(builder.modal.getByText(/the player cannot type/)).toHaveCount(0);
});

test("while debugging, the map and the forms show the amounts which are in a container", async ({ builder, context, page }) => {
  await builder.start("test-map.zip");
  const { modal } = builder;
  await builder.openFolders();
  await builder.edit("hall");
  await modal.getByRole("button", { name: "Add thing" }).click();
  await field(modal, "Unique name").fill("bag");
  await field(modal, "Container").selectOption("Things go in it");
  await builder.save();
  await builder.add("variable");
  await field(modal, "Unique name *").fill("money");
  await field(modal, "Initial value").fill("7");
  await builder.openSection("Inventory");
  await field(modal, "The player can take and drop it").check();
  await field(modal, "What the player types, e.g. coins").fill("silvery coins");
  await field(modal, "Text in the inventory").fill("{money} silvery coins");
  await builder.save();
  await builder.edit("bag");
  const contents = modal.getByRole("group", { name: "Contents of this thing" });
  await expect(contents).toHaveText("Empty");
  await builder.close();

  await builder.menu("Story", "Debug");
  const opening = context.waitForEvent("page");
  await page.getByRole("button", { name: "Start debugging" }).click();
  const game = new GamePage(await opening);
  await game.waitForPrompt();
  expect(await game.command("put 5 silvery coins in bag")).toContain("5 silvery coins");
  const box = page.locator(".svelte-flow__node").filter({ has: page.locator('.location-name button:text-is("hall")') });
  await box.getByRole("button", { name: "Things", exact: true }).click();
  const list = page.getByRole("dialog", { name: "Things in hall" });
  const bag = list.getByRole("group", { name: "bag" });
  await expect(bag.getByRole("button")).toHaveText(["bag", "5 silvery coins"]);
  await expect(list.getByRole("group", { name: "hero" }).getByRole("button")).toHaveText(["hero", "2 silvery coins"]);
  await bag.getByRole("button", { name: "bag" }).click();
  await builder.waitForModal();
  await expect(contents).toHaveText("5 silvery coins");
  await contents.getByRole("button").click();
  await expect(field(modal, "Value in the game")).toHaveValue("2");
});
