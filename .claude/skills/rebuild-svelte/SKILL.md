---
name: rebuild-svelte
description: Rebuild the bundle of the builder (builder-bundle.js), which contains the Svelte web components. Use after editing files under web/builder when npm run watch is not running.
---

Run this from the repo root:

```bash
(. "${NVM_DIR:-$HOME/.nvm}/nvm.sh" && nvm use && npm run build-builder)
```

- If `node_modules` is missing, run `npm install` first, then build again.
- If the build fails, show the error and stop. Do not change source files unless the user asks.
- If it succeeds, reply in one line, and list any Svelte compiler warnings.
