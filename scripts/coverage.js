// Measures how much of the sources is executed by the tests of the engine and of the pages together:
//
//   npm run coverage
//
// Everything is written in node_modules/.cache/coverage. The bundles in the root of the repo are not used or changed

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import instrument from "istanbul-lib-instrument";
import coverage from "istanbul-lib-coverage";
import sourceMaps from "istanbul-lib-source-maps";
import libReport from "istanbul-lib-report";
import reports from "istanbul-reports";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUTPUT = path.join(ROOT, "node_modules/.cache/coverage");
const HOOK = path.join(import.meta.dirname, "coverage-hook.cjs");

// The command fails if the total is lower. A bit less than the current figures, so that small changes do not matter
const THRESHOLDS = { "lines %": 92, "branches %": 72 };

const GROUPS = {
  total: /./,
  engine: /^aftertaste/,
  "page: Svelte": /^web.*\.svelte$/,
  "page: other": /^web.*\.js$/,
};

/** Resolves with whether the command succeeded, after printing its whole output */
function run(name, args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env } });
    let output = "";
    child.stdout.on("data", (data) => (output += data));
    child.stderr.on("data", (data) => (output += data));
    child.on("error", reject);
    child.on("close", (code) => {
      console.log(`\n== ${name}: ${code === 0 ? "passed" : "FAILED"}\n${output.trim()}`);
      resolve(code === 0);
    });
  });
}

const readCounters = (folder) =>
  fs
    .readdirSync(path.join(OUTPUT, folder))
    .map((file) => JSON.parse(fs.readFileSync(path.join(OUTPUT, folder, file), "utf8")));

/** The counters at 0 of the sources which are neither in the bundles nor used by the tests */
function readUnused(known) {
  return fs
    .globSync("{aftertaste,web}/**/*.{js,svelte}", { cwd: ROOT, exclude: ["**/node_modules/**", "web/vendor/**"] })
    .map((file) => path.join(ROOT, file))
    .filter((file) => !known.has(file))
    .flatMap((file) => {
      console.log(`Never loaded: ${path.relative(ROOT, file)}`);
      if (file.endsWith(".svelte")) return []; // it would have to be compiled
      const instrumenter = instrument.createInstrumenter({ esModules: true, compact: false });
      instrumenter.instrumentSync(fs.readFileSync(file, "utf8"), file);
      return { [file]: instrumenter.lastFileCoverage() };
    });
}

async function merge() {
  const counters = ["files", "engine", "web"].flatMap(readCounters);
  const map = coverage.createCoverageMap({});
  for (const item of [...counters, ...readUnused(new Set(counters.flatMap(Object.keys)))]) map.merge(item);
  // from the compiled components to their sources
  return sourceMaps.createSourceMapStore().transformCoverage(map);
}

function summarize(map, pattern) {
  const summary = coverage.createCoverageSummary();
  for (const file of map.files()) {
    if (pattern.test(path.relative(ROOT, file))) summary.merge(map.fileCoverageFor(file).toSummary());
  }
  const { lines, branches, functions } = summary;
  return { "lines %": lines.pct, "branches %": branches.pct, "functions %": functions.pct };
}

fs.rmSync(OUTPUT, { recursive: true, force: true });
for (const folder of ["engine", "web"]) fs.mkdirSync(path.join(OUTPUT, folder), { recursive: true });

if (!(await run("build", ["scripts/build.js", "--coverage"]))) process.exit(1);
const passed = await Promise.all([
  run("engine tests", ["--require", HOOK, "--test", "--test-reporter=dot", "tests/*.test.cjs"]),
  run("page tests", ["node_modules/@playwright/test/cli.js", "test", "--reporter=dot"], { COVERAGE: "1" }),
]);

console.log();
const map = await merge();
const context = libReport.createContext({ dir: path.join(OUTPUT, "report"), coverageMap: map });
reports.create("html").execute(context);
const summaries = Object.fromEntries(Object.entries(GROUPS).map(([name, pattern]) => [name, summarize(map, pattern)]));
console.table(summaries);
console.log(`Report: ${path.join(OUTPUT, "report/index.html")}`);
if (passed.includes(false)) {
  console.error("Some tests failed: the figures are not reliable");
  process.exitCode = 1;
}
for (const [name, threshold] of Object.entries(THRESHOLDS)) {
  if (summaries.total[name] >= threshold) continue;
  console.error(`The coverage is too low: ${name} is ${summaries.total[name]}, and must be at least ${threshold}`);
  process.exitCode = 1;
}
