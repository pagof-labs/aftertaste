import { mainAPI } from "../../../main/main-worker.js";
import { dataMap } from "../db/data-map.svelte.js";

/** Fetch again what was changed without saveChanges */
class EntityServices {
  async fetchStory() {
    dataMap.set("story", await mainAPI.fetchStory());
  }

  async fetchEntities(type) {
    dataMap.set(type, await mainAPI.fetchEntities(type));
  }
}

export const entityServices = new EntityServices();
