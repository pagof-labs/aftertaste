// Creates a folder with the whole software, the game and the builder, which can be uploaded to any static host:
//
//   npm run package-all
//
// The folder is dist/all, also zipped in dist/all.zip: both are replaced each time. For the game without the builder see
// package-game.js

import path from "node:path";
import { getGameFiles } from "../web/common/game-package.js";
import { createPackage, zipFolder } from "./package-game.js";

const OUTPUT = path.resolve(import.meta.dirname, "../dist/all");

const game = getGameFiles(null);

// Besides the bundles. A new file used by the builder must be added here, and one used by the game to game-package.js
const FILES = [
  ...game.files,
  "index.html",
  "builder.html",
  "web/builder/css/app.css",
  "web/builder/images/aftertaste-logo.png",
];

/** @param {string} output - The folder, which is deleted if it exists, with its zip */
export async function packageAll(output) {
  createPackage(output, [...game.bundles, "builder"], FILES);
  await zipFolder(output);
}

if (import.meta.main) {
  try {
    if (process.argv.length > 2) throw new Error("this command has no arguments");
    await packageAll(OUTPUT);
    const folder = path.relative(process.cwd(), OUTPUT);
    console.log(`The game and the builder are in ${folder} and ${folder}.zip`);
  } catch (error) {
    console.error(`Unable to package the game and the builder: ${error.message}`);
    process.exitCode = 1;
  }
}
