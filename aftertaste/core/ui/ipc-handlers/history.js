const { ADB } = require("../../../adb/adb");
const { getEntityRepo } = require("../../../brew/engine/adb/aftertaste-adb");
const storyFiles = require("../../../brew/engine/archiving/story-files");
const story = require("../../../brew/engine/game/story");
const { i18n, DEFAULT_LOCALE } = require("../../i18n");
const { entityTypes } = require("./entities/entity-types");

/*
 * What the user can undo and redo in the builder. A step is what one click changed: only its rows, and the rest of the story,
 * before and after. The history is only in memory
 */

const MAX_STEPS = 100;
const MAX_BYTES = 200 * 1024 * 1024; // of the zips of the steps, which have the images

/** @type {Array<{ label: string, rows: Object[], before: Object, after: Object }>} */
let done = [];
let undone = []; // the last one is the first to redo

const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Everything of the open story which is not in the ADB. These values are replaced and never modified, so the steps share them */
function getState() {
  const { descriptor, introId, locale, mainCharacterName } = story;
  const { folderExpansion, locationPositions, statusLine, automaticWords, chanceMax, style } = story;
  const files = descriptor ? storyFiles.get() : null;
  const inStory = { folderExpansion, locationPositions, statusLine, automaticWords, chanceMax, style };
  const fields = { descriptor, introId, locale, mainCharacterName, ...inStory };
  return { fields, files };
}

function setState({ fields, files }) {
  const isLocaleChanged = fields.locale !== story.locale;
  Object.assign(story, fields);
  if (files) storyFiles.set(files);
  if (isLocaleChanged) i18n.combinedLocale = story.locale ?? DEFAULT_LOCALE;
}

/** The folders can be expanded without a step: only the paths which the step changed go back */
function mergeExpansion(from, to) {
  const merged = { ...story.folderExpansion };
  for (const path of new Set([...Object.keys(from), ...Object.keys(to)])) {
    if (from[path] === to[path]) continue;
    if (to[path] === undefined) delete merged[path];
    else merged[path] = to[path];
  }
  return merged;
}

/** Forgets the oldest steps if they are too many, or if their images are too large. The last one always stays */
function trim() {
  const zips = new Set();
  let first = done.length;
  while (first > 0 && done.length - first < MAX_STEPS) {
    const { before, after } = done[first - 1];
    for (const { files } of [before, after]) if (files) zips.add(files.zip);
    const bytes = [...zips].reduce((sum, { byteLength }) => sum + byteLength, 0);
    if (bytes > MAX_BYTES && first < done.length) break;
    first--;
  }
  done = done.slice(first);
}

/**
 * Runs something which changes the open story: everything which does it must use this. If it fails, the story goes back as it
 * was. Otherwise it becomes a step, unless nothing is different
 * @param {string} label - What is changed, for the user
 * @param {function(): *} change - It can be asynchronous
 * @param {boolean} [isRecorded] - False for what is not worth a step
 */
async function runChange(label, change, isRecorded = true) {
  const snapshot = ADB.createSnapshot();
  const before = getState();
  let result;
  try {
    result = await change();
  } catch (error) {
    ADB.restoreSnapshot(snapshot);
    setState(before);
    throw error;
  }
  if (!isRecorded) return result;
  const rows = ADB.diffSnapshot(snapshot);
  const after = getState();
  if (rows.length === 0 && before.files?.zip === after.files?.zip && isSame(before.fields, after.fields)) return result;
  done.push({ label, rows, before, after });
  undone = [];
  trim();
  return result;
}

/** Brings the story to one side of a step. Returns what changed, as saveChanges in entity-writer.js does */
function apply({ label, rows, before, after }, side) {
  const [from, to] = side === "before" ? [after, before] : [before, after];
  ADB.applyDiff(rows, side);
  const folderExpansion = mergeExpansion(from.fields.folderExpansion, to.fields.folderExpansion);
  setState({ ...to, fields: { ...to.fields, folderExpansion } });

  const changed = [];
  const deleted = [];
  for (const type of Object.keys(entityTypes)) {
    const { name } = getEntityRepo(type); // the one of the table
    const ofType = rows.filter(({ table }) => table === name);
    const present = ofType.filter((item) => item[side]);
    const missing = ofType.filter((item) => !item[side]);
    if (present.length > 0) changed.push({ type, rows: present.map(({ row }) => ({ ...row })) });
    if (missing.length > 0) deleted.push({ type, ids: missing.map(({ row }) => row.id) });
  }
  return { label, changed, deleted, story: story.getInfo() };
}

/** Returns null if there is nothing to undo */
function undo() {
  const step = done.pop();
  if (!step) return null;
  undone.push(step);
  return apply(step, "before");
}

/** Returns null if there is nothing to redo */
function redo() {
  const step = undone.pop();
  if (!step) return null;
  done.push(step);
  return apply(step, "after");
}

/** To be called when another story is open */
function clear() {
  done = [];
  undone = [];
}

module.exports = { runChange, undo, redo, clear, MAX_STEPS };
