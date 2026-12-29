// Creates a folder with only what the game needs, without the builder, which can be uploaded to any static host:
//
//   npm run package-game                     the player loads a story from a file
//   npm run package-game -- my-story.zip     the game starts that story, and cannot load others
//
// The folder is dist/game, which is replaced each time. The builder creates the same package, in a zip: see
// web/builder/core/web-package.js

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import zipLoader from "../aftertaste/core/ui/zip-loader.js";
import { createGamePage, GAME_FILES, PACKAGED_STORY } from "../web/common/game-package.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUTPUT = path.join(ROOT, "dist/game");

/**
 * Builds the bundles in a new folder, and copies there the files which they need
 *
 * @param {string} output - The folder, which is deleted if it exists
 * @param {string[]} bundles - The names of the bundles: see build.js
 * @param {string[]} files - Files and folders, relative to the root of the repo
 */
export function createPackage(output, bundles, files) {
  fs.rmSync(output, { recursive: true, force: true });
  const build = path.join(import.meta.dirname, "build.js");
  const { status } = spawnSync(process.execPath, [build, ...bundles, `--out=${output}`], { stdio: "inherit" });
  if (status !== 0) throw new Error("the bundles cannot be built");

  for (const file of files) fs.cpSync(path.join(ROOT, file), path.join(output, file), { recursive: true });
}

/**
 * @param {string} output - The folder, which is deleted if it exists
 * @param {string} [story] - The path of the zip
 */
export async function packageGame(output, story) {
  // everything which can be wrong is checked before the previous package is deleted
  const zip = story && fs.readFileSync(story);
  // the same checks as the game, which here opens nothing
  if (zip) await zipLoader.loadUnifiedZip(zip, null, { game: { load: async () => {} } });
  const page = createGamePage(fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), Boolean(zip));

  createPackage(output, ["main", "game"], GAME_FILES);
  if (zip) fs.writeFileSync(path.join(output, PACKAGED_STORY), zip);
  fs.writeFileSync(path.join(output, "index.html"), page);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  try {
    if (args.length > 1 || args[0]?.startsWith("-")) throw new Error("the only argument is the zip of a story");
    await packageGame(OUTPUT, args[0]);
    console.log(`The game is in ${path.relative(process.cwd(), OUTPUT)}${args[0] ? `, with ${args[0]}` : ""}`);
  } catch (error) {
    console.error(`Unable to package the game: ${error.message}`);
    process.exitCode = 1;
  }
}
