import { SvelteMap } from "svelte/reactivity";

/**
 * The builder's copy of the story which is open in the worker: the rows of each entity type ("thing-status"), and "story".
 * Reading it in a component is reactive. The rows are not: replace them, never change them.
 */
class DataMap {
  #map = new SvelteMap();
  #version = $state(0);

  /** Changes when another story is loaded, but not when the story changes */
  get version() {
    return this.#version;
  }

  get(key) {
    return this.#map.get(key);
  }

  set(key, value) {
    this.#map.set(key, value);
  }

  /** Replaces everything with another story */
  load(data) {
    for (const key of [...this.#map.keys()]) if (!Object.hasOwn(data, key)) this.#map.delete(key);
    for (const [key, value] of Object.entries(data)) this.#map.set(key, value);
    this.#version++;
  }

  /**
   * Applies what a save or a delete did, as returned by the worker
   * @param {{changed: Array<{type: string, rows: Object[]}>, deleted: Array<{type: string, ids: number[]}>}} response
   */
  apply({ changed, deleted }) {
    for (const type of new Set([...changed, ...deleted].map((change) => change.type))) {
      const rows = new Map((this.get(type) ?? []).map((row) => [row.id, row]));
      for (const row of changed.find((c) => c.type === type)?.rows ?? []) rows.set(row.id, row);
      for (const id of deleted.find((d) => d.type === type)?.ids ?? []) rows.delete(id);
      // as the engine returns them: undo can bring back a row which was in the middle
      this.set(type, [...rows.values()].sort((a, b) => a.id - b.id));
    }
  }
}

export const dataMap = new DataMap();
