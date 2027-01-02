// How a story looks in the game: its font and its colors
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  page,
  startEngine,
  readStory,
  editStory,
  loadInBuilder,
  playStory,
  play,
  answerNext,
  nextMessage,
} = require("./helper.cjs");
const {
  FONTS,
  THEMES,
  THEME_PARTS,
  normalizeStyle,
  resolveStyle,
} = require("../aftertaste/brew/engine/utils/story-style");

const ROOT = path.join(__dirname, "..");

before(startEngine);

const setStyle = (style) => page.invoke("update-story-descriptor", { style });

async function readJson(data) {
  let json;
  await editStory(data, (content) => (json = structuredClone(content)));
  return json;
}

// from the definition of WCAG
function getContrast(...colors) {
  const [dark, light] = colors
    .map((color) => {
      const [r, g, b] = [1, 3, 5]
        .map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
        .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    })
    .sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

test("a style has only what is valid and different from the default", () => {
  for (const wrong of [
    undefined,
    null,
    "x",
    3,
    [],
    { font: "toString", theme: "constructor", colors: "x", images: "x" },
  ]) {
    assert.deepEqual(normalizeStyle(wrong), {});
  }
  assert.deepEqual(normalizeStyle({ font: "vt323", theme: "aftertaste", images: "pixels" }), {});
  assert.deepEqual(
    normalizeStyle({
      font: "georgia",
      theme: "paper",
      colors: { text: "#abcdef" }, // only a theme has colors
      images: "original",
      other: 1,
    }),
    { font: "georgia", theme: "paper", images: "original" },
  );
  const { font, colors, isPixelated } = resolveStyle({ theme: "paper" });
  assert.equal(font, FONTS.vt323);
  assert.deepEqual(colors, THEMES.paper.colors);
  assert.equal(isPixelated, true);
});

test("the themes have all the colors, and their texts can be read", () => {
  for (const [id, { colors }] of Object.entries(THEMES)) {
    assert.deepEqual(Object.keys(colors), Object.keys(THEME_PARTS), id);
    for (const color of Object.values(colors)) assert.match(color, /^#[\da-f]{6}$/, id);
    if (id === "aftertaste") continue; // as it has always been
    for (const part of ["text", "description", "pages", "highlight", "success", "error"]) {
      assert.ok(getContrast(colors[part], colors.background) >= 4.5, `${id}: ${part}`);
    }
    assert.ok(getContrast(colors.statusText, colors.statusBackground) >= 4.5, `${id}: status line`);
  }
});

test("the files of the fonts exist", () => {
  for (const file of Object.values(FONTS).flatMap(({ files = [] }) => files))
    assert.ok(fs.existsSync(path.join(ROOT, file)), file);
});

test("the CSS of the game has the same default style as the engine", async () => {
  const { toCssVariables, toStyleAttribute } = await import("../web/common/game-style.js");
  const css = fs.readFileSync(path.join(ROOT, "web/game/css/app.css"), "utf8");
  for (const [name, value] of Object.entries(toCssVariables())) assert.ok(css.includes(`  ${name}: ${value};`), name);
  assert.ok(!toStyleAttribute({ font: "courier" }).includes('"'));
});

test("the style is saved, and can be undone", async () => {
  await loadInBuilder(readStory("test.zip"));
  assert.ok(!("style" in (await readJson(await page.invoke("save-story-zip")))));
  await setStyle({ font: "georgia", theme: "nothing" });
  const style = { font: "georgia", theme: "paper" };
  await setStyle(style);
  const data = await page.invoke("save-story-zip");
  assert.deepEqual((await readJson(data)).style, style);

  const undone = await page.invoke("undo");
  assert.equal(undone.label, "style of the story");
  assert.deepEqual(undone.story.style, { font: "georgia" });
  assert.deepEqual((await page.invoke("redo")).story.style, style);

  assert.deepEqual((await loadInBuilder(data)).story.style, style);
  const wrong = await editStory(data, (content) => (content.style = { font: 7, ownTheme: null }));
  assert.deepEqual((await loadInBuilder(wrong)).story.style, {});
});

test("a new story can have a style", async () => {
  const style = { font: "times", theme: "amber" };
  assert.deepEqual((await loadInBuilder(await page.invoke("create-new-story", { style }))).story.style, style);
  assert.deepEqual((await loadInBuilder(await page.invoke("create-new-story"))).story.style, {});
});

test("the page receives the style before the first text, and null at the end of the game", async () => {
  const style = { theme: "green" };
  await loadInBuilder(await page.invoke("create-new-story", { style }));
  const events = [];
  page.on("story-style", (received) => events.push(received));
  page.on("terminal-print", () => events.push("text"));
  page.on("terminal-press-enter", () => page.send("keypress-enter"));
  await playStory();
  assert.deepEqual(events.slice(0, 2), [style, "text"]);

  events.length = 0;
  await play("look");
  assert.ok(events.every((event) => event === "text"));
  answerNext(true);
  const closed = nextMessage("story-style");
  page.send("terminal-input", "quit");
  assert.deepEqual(await closed, [null]);
});

test("a story has a copy of the theme of its author", async () => {
  const dusk = {
    name: " Dusk ",
    colors: {
      ...THEMES.paper.colors,
      text: "#ABCDEF",
      page: "red",
      frame: "#fff",
      error: "#123456;}",
      other: "#123456",
    },
  };
  const { page: defaultPage, frame, error } = THEMES.aftertaste.colors; // instead of the wrong ones
  const colors = { ...THEMES.paper.colors, text: "#abcdef", page: defaultPage, frame, error };
  const style = { theme: "amber", ownTheme: dusk }; // it replaces the ready-made theme
  const normalized = { ownTheme: { name: "Dusk", colors } };
  assert.deepEqual(normalizeStyle(style), normalized);
  assert.deepEqual(resolveStyle(style).colors, colors);
  for (const wrong of [null, "Dusk", {}, { name: " ", colors }, { name: "x".repeat(61), colors }, { name: "Dusk" }]) {
    assert.deepEqual(normalizeStyle({ theme: "amber", ownTheme: wrong }), { theme: "amber" });
  }
  const data = await page.invoke("create-new-story", { style });
  assert.deepEqual((await loadInBuilder(data)).story.style, normalized);
  assert.deepEqual((await readJson(await page.invoke("save-story-zip"))).style, normalized);
});

test("a file of themes is read as it was written, or refused", async () => {
  const { createThemeFile, parseThemeFile, mergeThemes } = await import("../web/builder/core/theme-files.js");
  const create = (name, colors = THEMES.blue.colors) => ({ name, colors: { ...colors } });
  const themes = [create("Dusk"), create("aftertaste 2", THEMES.paper.colors)];
  assert.deepEqual(parseThemeFile(createThemeFile(themes)), themes);

  const file = (...items) => createThemeFile(items);
  const { text, ...incomplete } = THEMES.blue.colors;
  for (const [content, error] of [
    ["not JSON", /has no themes/],
    ["null", /has no themes/],
    ["{}", /has no themes/],
    [file(), /has no themes/],
    [file(create("Dusk")).replace('"version": 1', '"version": 2'), /newer version/],
    [file(create("Dusk"), create("")), /must have a name/],
    [file(create("x".repeat(61))), /60 characters/],
    [file(create("PAPER")), /ready-made/],
    [file(create("Dusk"), create("dusk ")), /two themes/],
    [file(create("Dusk", incomplete)), /"Normal text" of the theme "Dusk"/],
    [file(create("Dusk", { ...THEMES.blue.colors, page: "red;" })), /"Page" of the theme "Dusk"/],
  ]) {
    assert.throws(() => parseThemeFile(content), error);
  }
  const merged = mergeThemes(themes, [create("dusk", THEMES.green.colors), create("Dawn")]);
  assert.deepEqual(
    merged.map(({ name }) => name),
    ["aftertaste 2", "Dawn", "dusk"],
  );
});

test("the groups of the colors have all of them, and a copy of a theme has a new name", async () => {
  const { COLOR_GROUPS, getCopyName, getNameError } = await import("../web/builder/core/theme-files.js");
  assert.deepEqual(Object.values(COLOR_GROUPS).flat().sort(), Object.keys(THEME_PARTS).sort());

  const themes = ["paper copy", "Dusk"].map((name) => ({ name, colors: THEMES.paper.colors }));
  assert.equal(getCopyName("Paper", []), "Paper copy");
  assert.equal(getCopyName("Paper", themes), "Paper copy 2");
  assert.equal(getNameError(getCopyName("x".repeat(60), themes), themes), "");
  assert.match(getNameError("dusk ", themes), /already a theme/);
});
