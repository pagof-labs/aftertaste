// Run by "npm version", between the change of package.json and the commit: gives the "Unreleased" section of the changelog
// the number and the date of the new version, and adds a new empty one. Candidates, such as 1.5.0-rc.1, change nothing.

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const CHANGELOG = path.join(ROOT, "CHANGELOG.md");
const HEADING = /^## \[Unreleased\]$/m;
const LINK = /^\[Unreleased\]: (\S+\/compare\/)(\S+?)\.\.\.(\S+)$/m;

const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));

if (version.includes("-")) {
  console.log(`${version} is a candidate: the changelog does not change`);
} else {
  release();
}

function release() {
  const changelog = fs.readFileSync(CHANGELOG, "utf8");
  if (!HEADING.test(changelog) || !LINK.test(changelog)) {
    throw new Error('CHANGELOG.md must have the heading "## [Unreleased]" and its link at the bottom');
  }
  if (changelog.includes(`## [${version}]`)) throw new Error(`CHANGELOG.md already has the version ${version}`);

  const released = changelog
    .replace(HEADING, `## [Unreleased]\n\n## [${version}] - ${today()}`)
    .replace(
      LINK,
      (_, compare, previous, branch) =>
        `[Unreleased]: ${compare}${version}...${branch}\n[${version}]: ${compare}${previous}...${version}`,
    );
  fs.writeFileSync(CHANGELOG, released);
}

/** The local date, as YYYY-MM-DD */
function today() {
  const now = new Date();
  const pad = (number) => String(number).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
