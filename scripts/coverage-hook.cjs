// Loaded by scripts/coverage.js in the processes of the engine tests: counts what is executed in the sources
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { registerHooks } = require("node:module");
const { fileURLToPath } = require("node:url");
const { createInstrumenter } = require("istanbul-lib-instrument");

const ROOT = path.join(__dirname, "..");
const OUTPUT = path.join(ROOT, "node_modules/.cache/coverage/engine");

registerHooks({
  load(url, context, nextLoad) {
    const loaded = nextLoad(url, context);
    if (!url.startsWith("file:")) return loaded;
    const file = fileURLToPath(url);
    if (!/^(aftertaste|web)[\\/].*\.js$/.test(path.relative(ROOT, file))) return loaded;
    const source = loaded.source?.toString() ?? fs.readFileSync(file, "utf8");
    // the same options as scripts/build.js
    const instrumenter = createInstrumenter({ esModules: true, compact: false });
    return { ...loaded, source: instrumenter.instrumentSync(source, file) };
  },
});

process.on("exit", () => {
  if (!globalThis.__coverage__) return;
  fs.writeFileSync(path.join(OUTPUT, `${crypto.randomUUID()}.json`), JSON.stringify(globalThis.__coverage__));
});
