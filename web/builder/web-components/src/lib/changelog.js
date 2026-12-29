// Reads CHANGELOG.md for the "About" panel. It knows only the Markdown which that file uses

/**
 * The versions, from the newest, without those which have no changes, such as an empty "Unreleased".
 * The items which are not under a heading are in a section without title.
 * @returns {{ version: string, date?: string, sections: { title: string, items: string[] }[] }[]}
 */
export function parseChangelog(markdown) {
  const versions = [];
  let sections;
  let items; // of the open section
  for (const line of markdown.split(/\r?\n/)) {
    const [, version, date] = /^## \[?([^\]\s]+)\]?(?: - (\S+))?$/.exec(line) ?? [];
    if (version) {
      sections = [];
      items = undefined;
      versions.push({ version, date, sections });
    } else if (!sections) {
      continue; // the introduction of the file
    } else if (line.startsWith("### ")) {
      items = [];
      sections.push({ title: line.slice(4).trim(), items });
    } else if (line.startsWith("- ")) {
      if (!items) sections.push({ title: "", items: (items = []) });
      items.push(line.slice(2).trim());
    } else if (/^\s+\S/.test(line) && items?.length > 0) {
      items[items.length - 1] += ` ${line.trim()}`; // an item continues on the next line
    }
  }
  return versions.filter(({ sections }) => sections.some(({ items }) => items.length > 0));
}

/** Splits a text into its plain, `code` and **bold** parts */
export function splitInline(text) {
  return text
    .split(/(`[^`]+`|\*\*.+?\*\*)/)
    .filter(Boolean)
    .map((part) => {
      if (/^`.+`$/.test(part)) return { type: "code", text: part.slice(1, -1) };
      if (/^\*\*.+\*\*$/.test(part)) return { type: "bold", text: part.slice(2, -2) };
      return { type: "plain", text: part };
    });
}
