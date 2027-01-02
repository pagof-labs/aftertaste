// Creates a folder with only what the game needs, without the builder, which can be uploaded to any static host:
//
//   npm run package-game                     the player loads a story from a file
//   npm run package-game -- my-story.zip     the game starts that story, and cannot load others
//
// The folder is dist/game, also zipped in dist/game.zip: both are replaced each time. The builder creates
// the same files, in a zip: see web/builder/core/web-package.js

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import zipLoader from "../aftertaste/core/ui/zip-loader.js";
import { createGamePage, getGameFiles, PACKAGED_STORY, readPackagedStory } from "../web/common/game-package.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUTPUT = path.join(ROOT, "dist/game");

/**
 * Builds the bundles in a new folder, and copies there the files which they need
 *
 * @param {string} output - The folder, which is deleted if it exists, with its zip
 * @param {string[]} bundles - The names of the bundles: see build.js
 * @param {string[]} files - Files and folders, relative to the root of the repo
 */
export function createPackage(output, bundles, files) {
  fs.rmSync(output, { recursive: true, force: true });
  fs.rmSync(`${output}.zip`, { force: true });
  const build = path.join(import.meta.dirname, "build.js");
  const { status } = spawnSync(process.execPath, [build, ...bundles, `--out=${output}`], { stdio: "inherit" });
  if (status !== 0) throw new Error("the bundles cannot be built");

  for (const file of files) fs.cpSync(path.join(ROOT, file), path.join(output, file), { recursive: true });
}

/**
 * Creates the zip of a folder, next to it and with the same name. The zip contains the folder itself
 *
 * @param {string} folder
 */
export async function zipFolder(folder) {
  const zip = new JSZip();
  for (const entry of fs.readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    // the names in a zip have always "/", also on Windows
    const name = path.relative(path.dirname(folder), file).replaceAll(path.sep, "/");
    zip.file(name, fs.readFileSync(file));
  }
  const options = { type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } };
  fs.writeFileSync(`${folder}.zip`, await zip.generateAsync(options));
}

/**
 * @param {string} output - The folder, which is deleted if it exists, with its zip
 * @param {string} [story] - The path of the zip
 */
export async function packageGame(output, story) {
  // everything which can be wrong is checked before the previous package is deleted
  const zip = story && fs.readFileSync(story);
  // the same checks as the game, which here opens nothing
  if (zip) await zipLoader.loadUnifiedZip(zip, null, { game: { load: async () => {} } });
  const contents = zip ? await readPackagedStory(zip) : null;
  const page = createGamePage(fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), contents);
  const { bundles, files } = getGameFiles(contents);

  createPackage(output, bundles, files);
  if (zip) fs.writeFileSync(path.join(output, PACKAGED_STORY), zip);
  fs.writeFileSync(path.join(output, "index.html"), page);
  await zipFolder(output);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  try {
    if (args.length > 1 || args[0]?.startsWith("-")) throw new Error("the only argument is the zip of a story");
    await packageGame(OUTPUT, args[0]);
    const folder = path.relative(process.cwd(), OUTPUT);
    console.log(`The game is in ${folder} and ${folder}.zip${args[0] ? `, with ${args[0]}` : ""}`);
  } catch (error) {
    console.error(`Unable to package the game: ${error.message}`);
    process.exitCode = 1;
  }
}
