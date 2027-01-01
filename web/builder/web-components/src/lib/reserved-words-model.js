/**
 * Converts reserved.json to rows which can be edited in a form, and back. Synonyms are edited as text, separated by
 * commas. The Japanese aliases are edited in the row of their English word.
 */

const SECTIONS = [
  { language: "english", name: "commands", title: "Commands", japanese: true },
  { language: "english", name: "directions", title: "Directions", japanese: true },
  { language: "english", name: "directionActions", title: "Verbs with a direction", japanese: true },
  { language: "english", name: "zeroActions", title: "Verbs without an object", japanese: true },
  { language: "english", name: "oneActions", title: "Verbs with one object", japanese: true, complement: true },
  {
    language: "english",
    name: "twoActions",
    title: "Verbs with two objects",
    japanese: true,
    complement: true,
    supplement: true,
  },
  { language: "english", name: "prepositions", title: "Prepositions" },
  { language: "english", name: "stopWords", title: "Stop words" },
  { language: "english", name: "names", title: "Entity names (used by dump)", readOnly: true },
  { language: "japanese", name: "particles", title: "Japanese particles" },
  { language: "japanese", name: "stopWords", title: "Japanese stop words" },
];

const LANGUAGES = ["english", "japanese"];
const ALIASES = "aliases";
// the tokenizer looks for up to three tokens at a time
const MAX_TOKENS = 3;

let lastKey = 0;

export function splitSynonyms(value) {
  return value
    .split(/[,、，]/)
    .map((synonym) => synonym.trim())
    .filter((synonym) => synonym !== "");
}

export function createRow(item = {}, locked = false) {
  return {
    key: ++lastKey,
    item,
    locked,
    text: item.text ?? "",
    synonyms: (item.synonyms ?? []).join(", "),
    japanese: "",
    complement: item.complement ?? "",
    supplement: item.supplement ?? "",
  };
}

/**
 * @param {string} contents the text of reserved.json
 * @param {{ words: Object<string, string[]>, closedSections: string[] }} engineWords
 */
export function parseReservedWords(contents, engineWords) {
  const file = JSON.parse(contents);
  if (!file?.english || !file?.japanese) throw new Error("the English or the Japanese words are missing");

  const sections = SECTIONS.map((definition) => ({
    ...definition,
    id: `${definition.language}-${definition.name}`,
    closed: engineWords.closedSections.includes(definition.name),
    rows: (file[definition.language][definition.name] ?? []).map((item) =>
      createRow(item, engineWords.words[definition.name]?.includes(item.text) ?? false),
    ),
  }));

  // aliases of something which has no row, such as a synonym, are not shown but they are kept
  const otherAliases = [];
  const englishSections = sections.filter(({ language, readOnly }) => language === "english" && !readOnly);
  for (const alias of file.japanese[ALIASES] ?? []) {
    const section = englishSections.find(({ rows }) => rows.some(({ text }) => text === alias.of));
    const row = section?.rows.find(({ text }) => text === alias.of);
    if (!row) {
      otherAliases.push(alias);
      continue;
    }
    section.japanese = true;
    row.japanese = [...splitSynonyms(row.japanese), ...(alias.synonyms ?? [])].join(", ");
  }

  return { file, sections, otherAliases };
}

function toItem(row) {
  const { text, complement, supplement, synonyms, ...others } = row.item;
  const item = { text: row.text.trim() };
  if (row.complement) item.complement = row.complement;
  if (row.supplement) item.supplement = row.supplement;
  const newSynonyms = splitSynonyms(row.synonyms);
  if (newSynonyms.length > 0) item.synonyms = newSynonyms;
  return { ...item, ...others };
}

function toAliases({ sections, otherAliases }) {
  const aliases = [];
  for (const { language, rows } of sections) {
    if (language !== "english") continue;
    for (const row of rows) {
      const synonyms = splitSynonyms(row.japanese);
      if (synonyms.length > 0) aliases.push({ of: row.text.trim(), synonyms });
    }
  }
  return [...aliases, ...otherAliases];
}

function formatValue(value) {
  if (Array.isArray(value)) return `[${value.map(formatValue).join(", ")}]`;
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  const fields = Object.entries(value).map(([key, field]) => `${JSON.stringify(key)}: ${formatValue(field)}`);
  return fields.length > 0 ? `{ ${fields.join(", ")} }` : "{}";
}

function formatSection(section) {
  if (!Array.isArray(section)) return formatValue(section);
  if (section.length === 0) return "[]";
  return `[\n${section.map((item) => `      ${formatValue(item)}`).join(",\n")}\n    ]`;
}

/** The new contents of reserved.json, with one word per line. What the form does not know is left as it was. */
export function formatReservedWords(model) {
  const file = { ...model.file };
  for (const language of LANGUAGES) file[language] = { ...file[language] };

  const setSection = (language, name, items) => {
    if (items.length > 0 || file[language][name]) file[language][name] = items;
  };
  setSection("japanese", ALIASES, toAliases(model));
  for (const { language, name, rows, readOnly } of model.sections) {
    if (!readOnly) setSection(language, name, rows.map(toItem));
  }

  const parts = Object.entries(file).map(([key, value]) => {
    if (!LANGUAGES.includes(key)) return `  ${JSON.stringify(key)}: ${formatValue(value)}`;
    const sections = Object.entries(value).map(([name, items]) => `    ${JSON.stringify(name)}: ${formatSection(items)}`);
    return `  ${JSON.stringify(key)}: {\n${sections.join(",\n")}\n  }`;
  });
  return `{\n${parts.join(",\n")}\n}\n`;
}

function findTextError(text, language) {
  if (/^\d/.test(text.normalize("NFKC"))) return `"${text}" starts with a digit`;
  if (language === "japanese") {
    // the tokenizer ignores these characters in the input
    if (/[\s、。!?]/.test(text.normalize("NFKC"))) return `"${text}" contains spaces or punctuation`;
    return null;
  }
  if (/\s\s|[^\S ]/.test(text)) return `"${text}" contains repeated or special spaces`;
  if (text.split(" ").length > MAX_TOKENS) return `"${text}" has more than ${MAX_TOKENS} words`;
  return null;
}

/** All the words of the file which have no editable row, with a description of where they are */
function* hiddenTexts({ file, sections, otherAliases }) {
  for (const alias of otherAliases) {
    for (const text of alias.synonyms ?? []) yield { text, where: `the aliases of "${alias.of}"` };
  }
  for (const language of LANGUAGES) {
    for (const [name, items] of Object.entries(file[language])) {
      const isEditable = sections.some((s) => s.language === language && s.name === name && !s.readOnly);
      if (name === ALIASES || isEditable || !Array.isArray(items)) continue;
      for (const item of items) {
        for (const text of [item.text, ...(item.synonyms ?? [])]) yield { text, where: name };
      }
    }
  }
}

/** Returns the error messages by row key. Rows without errors are not in the result. */
export function validateReservedWords(model) {
  const errors = {};
  const addError = (row, message) => {
    errors[row.key] ??= [];
    if (!errors[row.key].includes(message)) errors[row.key].push(message);
  };

  // Case matters: "I" is a stop word, and "i" is a synonym of "inventory"
  const uses = new Map();
  const addUse = (text, use) => {
    const normalized = text.normalize("NFKC");
    if (!uses.has(normalized)) uses.set(normalized, []);
    uses.get(normalized).push({ text, ...use });
  };

  for (const { text, where } of hiddenTexts(model)) addUse(text, { where });
  for (const section of model.sections) {
    if (section.readOnly) continue;
    for (const row of section.rows) {
      const text = row.text.trim();
      if (text === "") addError(row, "The word is required");
      const words = [
        ...[text, ...splitSynonyms(row.synonyms)].map((value) => [value, section.language]),
        ...splitSynonyms(row.japanese).map((value) => [value, "japanese"]),
      ];
      for (const [value, language] of words) {
        if (value === "") continue;
        const error = findTextError(value, language);
        if (error) addError(row, error);
        addUse(value, { row, where: `${section.title}${text ? ` (${text})` : ""}` });
      }
    }
  }

  for (const sameText of uses.values()) {
    if (sameText.length < 2) continue;
    for (const use of sameText) {
      if (!use.row) continue;
      const other = sameText.find((candidate) => candidate !== use);
      addError(
        use.row,
        other.row === use.row ? `"${use.text}" is repeated` : `"${use.text}" is also in ${other.where}`,
      );
    }
  }
  return errors;
}
