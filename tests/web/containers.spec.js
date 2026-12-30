// The things which contain others. No form creates them yet: the story is changed before it is loaded
import fs from "node:fs";
import JSZip from "jszip";
import { test, expect, storyPath } from "./fixtures.js";

/** test-map.zip with a chest in the hall, and a coin in the chest. The hidden location even has a position on the map */
async function readStoryWithChest() {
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
  zip.file(entry.name, JSON.stringify(story));
  return { name: "chest.zip", mimeType: "application/zip", buffer: await zip.generateAsync({ type: "nodebuffer" }) };
}

const load = async (builder) => {
  await builder.open();
  await builder.chooseStory(await readStoryWithChest());
  await expect(builder.title).not.toHaveValue("");
};

test("the location with the contents of a thing is not in the map, in the lists and in the exits", async ({ builder, page }) => {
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

test("the preference of the inventories also shows the contents, with only the name and the things", async ({ builder, page }) => {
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
