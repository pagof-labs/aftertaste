// Passes a story from the builder to the game, which opens in another tab. Uses IndexedDB, because a story can be larger
// than the space available in localStorage
import { createStore } from "./indexed-db.js";

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const withStore = createStore("aftertaste-play", "stories");

/**
 * Stores a story for the game
 * @param {ArrayBuffer} zip
 * @returns {Promise<number>} The key for takeStory
 */
export async function putStory(zip) {
  const key = Date.now();
  await withStore((store, toPromise) => {
    // stories which were never opened, e.g. because the browser blocked the new tab
    store.delete(IDBKeyRange.upperBound(key - MAX_AGE_MS));
    return toPromise(store.put(zip, key));
  });
  return key;
}

/**
 * Reads a story, and removes it
 * @param {number} key
 * @returns {Promise<ArrayBuffer|undefined>}
 */
export function takeStory(key) {
  return withStore(async (store, toPromise) => {
    const reading = toPromise(store.get(key));
    store.delete(key);
    return reading;
  });
}
