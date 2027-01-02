import JSZip from "jszip";
// not fetched: Live Server adds its own script to the pages
import indexHtml from "../../../index.html?raw";
import { createGamePage, getGameFiles, PACKAGED_STORY, readPackagedStory } from "../../common/game-package.js";

async function fetchFile(path) {
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${path}: ${response.status} ${response.statusText}`);
  return response.arrayBuffer();
}

/**
 * Creates the same package as `npm run package-game -- story.zip`, with the files of this site. They are at the root of the zip
 * @param {ArrayBuffer} story - The zip of the story
 * @returns {Promise<Blob>}
 */
export async function createWebBundle(story) {
  const contents = await readPackagedStory(story);
  const page = createGamePage(indexHtml, contents);
  const { bundles, files: others } = getGameFiles(contents);
  const paths = [...bundles.map((name) => `${name}-bundle.js`), ...others];
  const files = await Promise.all(paths.map(fetchFile));

  const zip = new JSZip();
  zip.file("index.html", page);
  zip.file(PACKAGED_STORY, story);
  paths.forEach((path, i) => zip.file(path, files[i]));
  return zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 9 } });
}
