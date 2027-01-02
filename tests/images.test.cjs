// The images of the location statuses, of any type
const { test, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const helper = require("./helper.cjs");
const { page, startEngine, readStory, loadInBuilder, saveChanges, saveEntity, findStatusId, playStory, play } = helper;

const PNG = `data:image/png;base64,${btoa("png")}`;
const GIF = `data:image/gif;base64,${btoa("gif")}`;
const SVG = `data:image/svg+xml;base64,${btoa('<svg viewBox="0 0 400 225"><path stroke="#000000" d="M0 0H9"/></svg>')}`;

const messages = [];
before(async () => {
  await startEngine();
  page.on("show-picture", (url) => messages.push(url));
  page.on("show-picture-canvas", () => messages.push("canvas"));
  page.on("hide-picture", () => messages.push("hide"));
  page.on("put-picture-canvas-pixels", (pixels) => messages.push(...new Set(pixels.map(([, , color]) => color))));
  page.on("terminal-press-enter", helper.pressEnter);
});

let initial, opened;
beforeEach(async () => {
  await loadInBuilder(readStory("test.zip"));
  [initial, opened] = [await findStatusId("garden", "initial"), await findStatusId("garden", "door.opened")];
});

const setImage = (statusId, dataUrl) => saveChanges({ action: "set-image", statusId, dataUrl });
const image = (name) => page.invoke("fetch-image-file", name);
const setStyle = (style) => page.invoke("update-story-descriptor", { style });

/** The files of the images of the garden, in the saved zip */
async function getFiles(name = "garden") {
  const zip = await JSZip.loadAsync(await page.invoke("save-story-zip"));
  return zip.file(new RegExp(`/images/${name}-`)).map((file) => file.name.split("/").at(-1)).sort();
}

test("an image replaces the one of another type", async () => {
  await setImage(initial, PNG);
  assert.equal(await image("garden-initial"), PNG);
  assert.deepEqual(await getFiles(), ["garden-door.opened.svg", "garden-initial.png"]);
  assert.equal(await page.invoke("count-other-images"), 1);
  await setImage(initial, GIF);
  assert.deepEqual(await getFiles(), ["garden-door.opened.svg", "garden-initial.gif"]);
  await page.invoke("undo");
  assert.equal(await image("garden-initial"), PNG);
  await setImage(initial, null);
  assert.deepEqual(await getFiles(), ["garden-door.opened.svg"]);
  assert.equal(await page.invoke("count-other-images"), 0);
});

test("other types of files are refused", async () => {
  const before = await image("garden-initial");
  for (const type of ["text/html", "image/tiff"]) {
    await assert.rejects(setImage(initial, `data:${type};base64,AAAA`), /type of image cannot be used/);
  }
  assert.equal(await image("garden-initial"), before);
});

test("the images keep their types when they are renamed, also if two names are swapped", async () => {
  await setImage(initial, PNG);
  const svg = await image("garden-door.opened");
  await saveChanges(
    { action: "save", type: "location-status", data: { id: initial, label: "door.opened" } },
    { action: "save", type: "location-status", data: { id: opened, label: "initial" } },
  );
  assert.deepEqual([await image("garden-initial"), await image("garden-door.opened")], [svg, PNG]);
  assert.deepEqual(await getFiles(), ["garden-door.opened.png", "garden-initial.svg"]);

  const { id } = (await page.invoke("fetch-entities", "location")).find(({ name }) => name === "garden");
  await saveEntity("location", { id, name: "park" });
  assert.deepEqual(await getFiles(), []);
  assert.deepEqual(await getFiles("park"), ["park-door.opened.png", "park-initial.svg"]);
});

test("the game draws an SVG with pixels or shows it as it is, and never changes the others", async () => {
  const shed = await findStatusId("toolshed", "initial");
  const look = async () => {
    await playStory();
    messages.length = 0;
    await play("look");
    return [...messages];
  };
  await setImage(shed, SVG);
  const svg = await image("toolshed-initial");
  await setStyle({ ownTheme: { name: "Dusk", colors: { pictureLines: "#123456" } } });
  assert.deepEqual(await look(), ["canvas", "#123456"]);
  await loadInBuilder(await page.invoke("save-story-zip"));
  await setStyle({ images: "original" });
  assert.deepEqual(await look(), [svg]);

  for (const style of [{ images: "original" }, {}]) {
    await loadInBuilder(await page.invoke("save-story-zip"));
    await setImage(shed, PNG);
    await setStyle(style);
    assert.deepEqual(await look(), [PNG]);
  }
});

test("another status inherits an image of any type, unless it has none", async () => {
  const shed = await findStatusId("toolshed", "initial");
  const other = await findStatusId("toolshed", "door.opened");
  await saveChanges({ action: "set-image", statusId: shed, dataUrl: PNG }, { action: "set-image", statusId: other, dataUrl: null });
  const open = async () => {
    await playStory();
    messages.length = 0;
    await play("open door");
    return messages.at(-1);
  };
  assert.equal(await open(), PNG);
  await loadInBuilder(await page.invoke("save-story-zip"));
  await saveEntity("location-status", { id: other, noImage: true });
  assert.equal(await open(), "hide");

  await loadInBuilder(await page.invoke("save-story-zip"));
  await saveEntity("location-status", { id: shed, dark: true });
  await playStory();
  messages.length = 0;
  await play("look");
  assert.deepEqual(messages, ["hide"]);
});

test("a command goes on without the picture if the renderer cannot be loaded", async () => {
  await playStory();
  const { importScripts, rasterizeSvg } = globalThis;
  delete globalThis.rasterizeSvg;
  globalThis.importScripts = () => {
    throw new Error("no network");
  };
  const { error } = console;
  const logged = [];
  console.error = (...args) => logged.push(args.join(" "));
  try {
    messages.length = 0;
    assert.ok((await play("look")).length > 0);
    assert.deepEqual(messages, ["hide"]);
  } finally {
    console.error = error;
    Object.assign(globalThis, { importScripts, rasterizeSvg });
  }
  messages.length = 0;
  await play("look");
  assert.equal(messages[0], "canvas");
});
