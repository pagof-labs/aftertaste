// The changelog in the "About" panel of the builder
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parseChangelog, splitInline } = require("../web/builder/web-components/src/lib/changelog.js");

test("the changelog is split into versions, sections and items", () => {
  const markdown = `# Changelog

The introduction.

## [Unreleased]

## [1.1.0] - 2026-01-02

### Added

- One, which
  continues.
- Two.

### Fixed

- Three.

## 1.0.0 - 2025-01-02

- First version.

[1.1.0]: https://example.com
`;
  assert.deepEqual(parseChangelog(markdown), [
    {
      version: "1.1.0",
      date: "2026-01-02",
      sections: [
        { title: "Added", items: ["One, which continues.", "Two."] },
        { title: "Fixed", items: ["Three."] },
      ],
    },
    { version: "1.0.0", date: "2025-01-02", sections: [{ title: "", items: ["First version."] }] },
  ]);
  const [unreleased] = parseChangelog("## [Unreleased]\n\n### Added\n\n- New.\n");
  assert.equal(unreleased.version, "Unreleased");
  assert.equal(unreleased.date, undefined);
});

test("nothing of the real changelog is lost", () => {
  const markdown = fs.readFileSync(path.join(__dirname, "../CHANGELOG.md"), "utf8");
  const items = parseChangelog(markdown).flatMap(({ sections }) => sections.flatMap(({ items }) => items));
  assert.equal(items.length, markdown.match(/^- /gm).length);
});

test("the code and the bold texts of the changelog are recognized", () => {
  assert.deepEqual(splitInline("**Breaking:** use `x * y`."), [
    { type: "bold", text: "Breaking:" },
    { type: "plain", text: " use " },
    { type: "code", text: "x * y" },
    { type: "plain", text: "." },
  ]);
});
