// Builds the bundles loaded by the pages, into the root of the repo:
//
//   node scripts/build.js                 all the bundles, minified
//   node scripts/build.js main game       only some of them
//   node scripts/build.js --watch         not minified, with source maps, and builds again when a source changes
//   node scripts/build.js --out=folder    into another folder, instead of the root
//   node scripts/build.js --coverage      with the counters read by scripts/coverage.js, into its own folder

import fs from "node:fs";
import path from "node:path";
import { build, createLogger } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

const ROOT = path.resolve(import.meta.dirname, "..");
const COVERAGE = path.join(ROOT, "node_modules/.cache/coverage");

const BUNDLES = {
  main: { entry: "aftertaste/main.js", output: "main-bundle.js" },
  svg: { entry: "aftertaste/svg-renderer.js", output: "svg-bundle.js" },
  game: { entry: "web/game/app.js", output: "game-bundle.js" },
  builder: { entry: "web/builder/app.js", output: "builder-bundle.js", plugins: [svelte()] },
};

// The bundles go next to the pages on purpose, and nothing else is written or emptied there
const logger = createLogger("warn");
const { warn } = logger;
logger.warn = (message, options) => {
  if (!message.includes("build.outDir must not be the same directory of root")) warn(message, options);
};

function buildBundle({ entry, output, plugins = [] }, { isWatch, instrument, out }) {
  if (instrument) plugins = addCounters(plugins, output, instrument);
  const outDir = instrument ? path.join(COVERAGE, "bundles") : out;
  return build({
    root: ROOT,
    configFile: false,
    publicDir: false,
    logLevel: "warn", // for the progress messages, which do not go through the logger
    customLogger: logger,
    plugins: [...plugins, logBuilds(output)],
    build: {
      outDir,
      emptyOutDir: false, // it can be the root of the repo!
      modulePreload: false,
      chunkSizeWarningLimit: Infinity,
      minify: isWatch || instrument ? false : "oxc",
      sourcemap: isWatch ? "inline" : false,
      watch: isWatch ? {} : null,
      rolldownOptions: {
        input: path.join(ROOT, entry),
        output: {
          format: "iife",
          entryFileNames: output,
          // the engine reads the names of its classes, e.g. to find the executors and in the savegames
          keepNames: true,
        },
      },
    },
  });
}

/**
 * Counts what is executed. The plain sources are instrumented before the other plugins, exactly as coverage-hook.cjs does
 * for the tests of the engine: otherwise the two could not be merged. The Svelte ones only after they are compiled.
 */
function addCounters(plugins, output, createInstrumenter) {
  const empty = {}; // the counters at 0 of all the files, also of those which are not executed
  const counter = (enforce) => ({
    name: `coverage-${enforce}`,
    enforce,
    transform(code, id) {
      if (!/^(aftertaste|web)[\\/].*\.(js|svelte)$/.test(path.relative(ROOT, id))) return;
      const isSvelte = /\.svelte(\.js)?$/.test(id);
      if (isSvelte !== (enforce === "post")) return;
      const instrumenter = createInstrumenter({ esModules: true, compact: false, produceSourceMap: true });
      const instrumented = instrumenter.instrumentSync(code, id, isSvelte ? this.getCombinedSourcemap() : undefined);
      empty[id] = instrumenter.lastFileCoverage();
      return { code: instrumented, map: instrumenter.lastSourceMap() };
    },
  });
  const writer = {
    name: "coverage-files",
    writeBundle() {
      fs.mkdirSync(path.join(COVERAGE, "files"), { recursive: true });
      fs.writeFileSync(path.join(COVERAGE, "files", `${output}.json`), JSON.stringify(empty));
    },
  };
  return [counter("pre"), ...plugins, counter("post"), writer];
}

function logBuilds(output) {
  let start;
  return {
    name: "log-builds",
    buildStart() {
      start = Date.now();
    },
    writeBundle() {
      console.log(`${new Date().toLocaleTimeString()} ${output} built in ${Date.now() - start} ms`);
    },
  };
}

const args = process.argv.slice(2);
const isWatch = args.includes("--watch");
const isCoverage = args.includes("--coverage");
const OUT = "--out=";
const out = path.resolve(ROOT, args.find((arg) => arg.startsWith(OUT))?.slice(OUT.length) ?? "");
const names = args.filter((arg) => !["--watch", "--coverage"].includes(arg) && !arg.startsWith(OUT));
const unknown = names.filter((name) => !BUNDLES[name]);
if (unknown.length > 0) {
  console.error(`Unknown bundle: ${unknown.join(", ")}. The bundles are: ${Object.keys(BUNDLES).join(", ")}`);
  process.exit(1);
}

const instrument = isCoverage && (await import("istanbul-lib-instrument")).default.createInstrumenter;
const results = await Promise.allSettled(
  (names.length > 0 ? names : Object.keys(BUNDLES)).map((name) =>
    buildBundle(BUNDLES[name], { isWatch, instrument, out })
  )
);
for (const { reason } of results.filter(({ status }) => status === "rejected")) {
  console.error(reason);
  process.exitCode = 1;
}
