const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const {
  page,
  startEngine,
  storyFiles,
  readStory,
  loadInBuilder,
  saveChanges,
  saveEntity,
  findStatusId,
  assertIndexes,
} = require("./helper.cjs");
const JSZip = require("jszip");
const { ADB } = require("../aftertaste/adb/adb");
const { i18n } = require("../aftertaste/core/i18n");
const { Word } = require("../aftertaste/brew/engine/adb/entities/word");
const { getHiddenLocationIds } = require("../aftertaste/brew/engine/adb/containers");
const { setLogLevel, LogLevel } = require("../aftertaste/brew/engine/utils/log");
const reservedWords = require("../aftertaste/brew/engine/archiving/loader/reserved-words");

before(startEngine);

const rows = () =>
  Object.fromEntries(Object.entries(ADB.dump().tables).map(([name, table]) => [name, structuredClone(table.by.id)]));

for (const file of storyFiles()) {
  test(`${file} has the same rows after saving and loading it again`, async () => {
    await loadInBuilder(readStory(file));
    const original = rows();
    assert.ok(Object.keys(original.Location).length > 0);

    assertIndexes(ADB.dump());

    const saved = await page.invoke("save-story-zip");
    await loadInBuilder(saved);
    assert.deepEqual(rows(), original);
  });
}

test("x is a synonym of examine in all the stories, and in the new ones", async () => {
  for (const data of [...storyFiles().map(readStory), await page.invoke("create-new-story")]) {
    await loadInBuilder(data);
    assert.equal(Word.findByText("x").getCanonical().text, "examine");
  }
});

test("a file with wrong indexes is repaired", async () => {
  const zip = await JSZip.loadAsync(readStory("test.zip"));
  const [file] = zip.file(/story.json$/);
  const content = JSON.parse(await file.async("string"));
  const { by } = content.db.tables.Thing;
  // a duplicate, a row which was moved, and a relation which did not exist yet
  by.LocationId = { 1: [1, 1, 1], 99: [1] };
  delete by.StatusId;
  zip.file(file.name, JSON.stringify(content));

  await loadInBuilder(await zip.generateAsync({ type: "arraybuffer" }));
  assertIndexes(ADB.dump());
  assert.ok(ADB.dump().tables.Thing.by.StatusId);

  const saved = await JSZip.loadAsync(await page.invoke("save-story-zip"));
  assertIndexes(JSON.parse(await saved.file(/story.json$/)[0].async("string")).db);
});

test("a new story can be saved and loaded", async () => {
  await loadInBuilder(await page.invoke("create-new-story"));
  const story = await page.invoke("fetch-story");
  assert.equal(story.descriptor.title, "New Story");
  assert.equal(story.mainCharacterName, "hero");
});

const fileNames = (zip) => Object.values(zip.files).filter((file) => !file.dir).map((file) => file.name).toSorted();

const svg = (id) => `<svg id="${id}"/>`;
const dataUrl = (id) => `data:image/svg+xml;base64,${btoa(svg(id))}`;
const savedZip = async () => JSZip.loadAsync(await page.invoke("save-story-zip"));

test("the images are saved, replaced and deleted, also if the calls overlap", async () => {
  await loadInBuilder(readStory("test.zip"));
  const original = fileNames(await JSZip.loadAsync(readStory("test.zip")));
  const [garden, tower] = [await findStatusId("garden", "initial"), await findStatusId("tower", "initial")];

  await Promise.all([
    saveChanges({ action: "set-image", statusId: garden, dataUrl: dataUrl("a") }),
    saveChanges({ action: "set-image", statusId: tower, dataUrl: null }),
    saveChanges({ action: "set-image", statusId: garden, dataUrl: dataUrl("a2") }),
  ]);
  assert.equal(await page.invoke("fetch-image-file", "garden-initial.svg"), dataUrl("a2"));
  assert.equal(await page.invoke("fetch-image-file", "tower-initial.svg"), null);

  assert.ok((await page.invoke("save-story-zip")) instanceof ArrayBuffer);
  const zip = await savedZip();
  assert.deepEqual(fileNames(zip), original.filter((name) => !name.includes("tower")));
  assert.equal(await zip.file("test/images/garden-initial.svg").async("string"), svg("a2"));
});

test("the images are renamed with their location and status, also if two names are swapped", async () => {
  await loadInBuilder(readStory("test.zip"));
  const statuses = await page.invoke("fetch-entities", "location-status");
  const image = (name) => page.invoke("fetch-image-file", `${name}.svg`);
  const [initial, opened] = [await image("garden-initial"), await image("garden-door.opened")];
  assert.ok(initial && opened && initial !== opened);

  const ids = [await findStatusId("garden", "initial"), await findStatusId("garden", "door.opened")];
  await saveChanges(
    { action: "save", type: "location-status", data: { id: ids[0], label: "door.opened" } },
    { action: "save", type: "location-status", data: { id: ids[1], label: "initial" } },
  );
  assert.deepEqual([await image("garden-initial"), await image("garden-door.opened")], [opened, initial]);

  const { LocationId } = statuses.find(({ id }) => id === ids[0]);
  await saveEntity("location", { id: LocationId, name: "park" });
  assert.deepEqual([await image("park-initial"), await image("park-door.opened")], [opened, initial]);
  assert.deepEqual([await image("garden-initial"), await image("garden-door.opened")], [null, null]);
});

test("the images follow the artifact id", async () => {
  await loadInBuilder(readStory("test.zip"));
  await page.invoke("update-story-descriptor", { artifactId: "renamed" });
  const zip = await JSZip.loadAsync(await page.invoke("save-story-zip"));
  const original = fileNames(await JSZip.loadAsync(readStory("test.zip")));
  assert.deepEqual(fileNames(zip), original.map((name) => name.replace(/^test/, "renamed")));
});

test("stories opened at the same time are loaded one after the other", async () => {
  const [first, second] = await Promise.all(["test-map.zip", "test.zip"].map((file) => loadInBuilder(readStory(file))));
  assert.notEqual(first.story.descriptor.refId.artifactId, second.story.descriptor.refId.artifactId);
  assert.deepEqual(await page.invoke("fetch-story"), second.story);
  assert.deepEqual(fileNames(await savedZip()), fileNames(await JSZip.loadAsync(readStory("test.zip"))));
});

test("the stats of the builder are not saved in the story", async () => {
  await loadInBuilder(readStory("test.zip"));
  const zip = await JSZip.loadAsync(await page.invoke("save-story-zip"));
  const { stats } = JSON.parse(await zip.file(/story.json$/)[0].async("string"));
  assert.equal(stats.totalPlayTime, 0);
  assert.deepEqual(stats.distinctLocationsArray, []);
});

const readStoryJson = async (zip) => JSON.parse(await zip.file(/story.json$/)[0].async("string"));

/** The story as if it was saved before the optional node existed: the builder adds it when the story is saved again. */
const readStoryWithout = async (node, name) => {
  const zip = await JSZip.loadAsync(readStory(name));
  const { [node]: _, ...content } = await readStoryJson(zip);
  zip.file(zip.file(/story.json$/)[0].name, JSON.stringify(content));
  return zip.generateAsync({ type: "arraybuffer" });
};

test("which folders are expanded is saved in an optional node of the story", async () => {
  const setStatuses = (statuses) => saveChanges({ action: "set-folder-expansion", statuses });
  const { story } = await loadInBuilder(readStory("test-consequences.zip"));
  assert.deepEqual(story.folderExpansion, {});
  assert.ok(!("folderExpansion" in (await readStoryJson(await savedZip()))));

  const response = await setStatuses({ story: false, "story/locations": false, __others__: true });
  assert.deepEqual(response.story.folderExpansion, { story: false, "story/locations": false, __others__: true });
  await setStatuses({ story: true, "story/locations": null });
  const expected = { story: true, __others__: true };
  assert.deepEqual((await readStoryJson(await savedZip())).folderExpansion, expected);
  assert.deepEqual((await loadInBuilder(await page.invoke("save-story-zip"))).story.folderExpansion, expected);

  // another story has its own
  const other = await readStoryWithout("folderExpansion", "test.zip");
  assert.deepEqual((await loadInBuilder(other)).story.folderExpansion, {});
});

test("the statuses of the folders do not change if an operation fails", async (t) => {
  const { error } = console;
  t.after(() => (console.error = error));
  console.error = () => {}; // the errors are expected
  await loadInBuilder(readStory("test-consequences.zip"));
  await saveChanges({ action: "set-folder-expansion", statuses: { story: false } });
  const collapse = { action: "set-folder-expansion", statuses: { story: null, "story/locations": false } };
  await assert.rejects(saveChanges(collapse, { action: "save", type: "entity-folder", data: { path: "" } }), /path/);
  await assert.rejects(saveChanges({ ...collapse, statuses: { story: "no" } }), /wrong status/);
  assert.deepEqual((await page.invoke("fetch-story")).folderExpansion, { story: false });
});

test("wrong statuses of the folders are ignored", async () => {
  for (const [folderExpansion, expected] of [
    [null, {}],
    ["wrong", {}],
    [{ story: false, "story/locations": "no", "story/characters": null }, { story: false }],
  ]) {
    const zip = await JSZip.loadAsync(readStory("test-consequences.zip"));
    const [file] = zip.file(/story.json$/);
    zip.file(file.name, JSON.stringify({ ...(await readStoryJson(zip)), folderExpansion }));
    const { story } = await loadInBuilder(await zip.generateAsync({ type: "arraybuffer" }));
    assert.deepEqual(story.folderExpansion, expected);
  }
});

test("the positions of the locations are saved in an optional node of the story", async () => {
  // the older files have no positions: they are given when the story is opened, and saved with it
  const { story, location, character, thing } = await loadInBuilder(await readStoryWithout("locationPositions", "test.zip"));
  const hiddenIds = getHiddenLocationIds(character, thing);
  const ids = location.filter(({ id }) => !hiddenIds.has(id)).map(({ id }) => String(id));
  assert.deepEqual(Object.keys(story.locationPositions).sort(), ids.sort());

  const [id] = ids;
  await saveChanges({ action: "set-location-positions", positions: { [id]: { x: 33, y: -44 } } });
  const { layer } = story.locationPositions[id];
  const expected = { ...story.locationPositions, [id]: { x: 33, y: -44, layer } };
  assert.deepEqual((await readStoryJson(await savedZip())).locationPositions, expected);
  assert.deepEqual((await loadInBuilder(await page.invoke("save-story-zip"))).story.locationPositions, expected);

  // a wrong position is the same as a missing one
  for (const locationPositions of [null, "wrong", { [id]: null }, { [id]: { x: "1", y: 2, layer: 0 } }]) {
    const zip = await JSZip.loadAsync(readStory("test.zip"));
    const [file] = zip.file(/story.json$/);
    zip.file(file.name, JSON.stringify({ ...(await readStoryJson(zip)), locationPositions }));
    const loaded = await loadInBuilder(await zip.generateAsync({ type: "arraybuffer" }));
    assert.deepEqual(loaded.story.locationPositions, story.locationPositions);
  }
});

test("a file saved before a table existed can be loaded", async () => {
  await loadInBuilder(readStory("test.zip"));
  const names = Object.keys(ADB.dump().tables).filter((name) => !["Location", "Character"].includes(name));
  for (const name of names) {
    const zip = await JSZip.loadAsync(readStory("test.zip"));
    const [file] = zip.file(/story.json$/);
    const content = JSON.parse(await file.async("string"));
    delete content.db.tables[name];
    zip.file(file.name, JSON.stringify(content));

    await loadInBuilder(await zip.generateAsync({ type: "arraybuffer" }));
    assertIndexes(ADB.dump());
    assert.ok(ADB.dump().tables[name].by.id, name);
    if (name === "Word") {
      // the table can be written too
      const { savedId } = await saveEntity("word", { text: "added", type: null });
      assert.equal(savedId, 1);
    }
  }
});

test("a file without the name of the main character can be loaded", async (t) => {
  const { warn } = console;
  t.after(() => {
    console.warn = warn;
    setLogLevel(LogLevel.ERROR);
  });
  setLogLevel(LogLevel.WARNING);
  const warnings = [];
  console.warn = (...values) => warnings.push(values.join(" "));

  // [story, main character, whether it is only a guess]
  const cases = [
    ["test-map.zip", "hero", false], // the only character
    ["test-consequences.zip", "hero", false], // the only one which is not visible
    ["test.zip", "nix", true], // the first one
  ];
  for (const [name, mainCharacter, isGuess] of cases) {
    warnings.length = 0;
    const zip = await JSZip.loadAsync(readStory(name));
    const [file] = zip.file(/story.json$/);
    const content = JSON.parse(await file.async("string"));
    delete content.mainCharacterName;
    zip.file(file.name, JSON.stringify(content));

    const { story } = await loadInBuilder(await zip.generateAsync({ type: "arraybuffer" }));
    assert.equal(story.mainCharacterName, mainCharacter, name);
    assert.equal(warnings.some((text) => text.includes(`Using first character '${mainCharacter}'`)), isGuess, name);
  }
});

test("only a character of the story can become the main one", async () => {
  await loadInBuilder(readStory("test.zip"));
  const before = await page.invoke("fetch-story");
  await assert.rejects(
    page.invoke("update-story-descriptor", { title: "Another", mainCharacterName: "nobody" }),
    /'nobody' not found/
  );
  assert.deepEqual(await page.invoke("fetch-story"), before);
  await page.invoke("update-story-descriptor", { mainCharacterName: "nix" });
  assert.equal((await page.invoke("fetch-story")).mainCharacterName, "nix");
});

/** Everything the page can see of the open story */
const openStory = async () => {
  const story = await page.invoke("fetch-story");
  return { story, rows: rows(), isJapanese: i18n.isJapanese };
};

test("creating a new story does not change the open one, also if it fails", async (t) => {
  await loadInBuilder(readStory("test_ja.zip"));
  await saveEntity("word", { text: "unsaved", type: null });
  const before = await openStory();
  assert.equal(before.isJapanese, true);

  await page.invoke("create-new-story");
  assert.deepEqual(await openStory(), before);

  const { error } = console;
  t.after(() => (console.error = error));
  console.error = () => {}; // the error is expected
  t.mock.method(reservedWords, "load", () => { throw new Error("boom"); });
  await assert.rejects(page.invoke("create-new-story"), /boom/);
  assert.deepEqual(await openStory(), before);
  await page.invoke("save-story-zip");
});
