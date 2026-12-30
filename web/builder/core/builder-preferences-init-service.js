import * as preferences from "../../common/preferences.js";

const INITIAL_PREFERENCES = Object.freeze({
  "builder.show-inventory-locations": {value: false, description: "Show the inventories and the contents of the containers as locations in the builder"},
  "builder.show-reserved-words": {value: false, description: "Show reserved words in the builder"},
  "builder.show-protected-words": {value: false, description: "Show protected words in the builder"},
  "builder.show-distant-layers": {value: false, description: "Show two layers above and below in the location map, instead of one"},
  "builder.auto-save-reverse-directions": {value: true, description: "Auto-save reverse directions in a location status"},
});

// Export descriptions map for use in UI components
export const PREFERENCE_DESCRIPTIONS = Object.freeze(
  Object.fromEntries(
    Object.entries(INITIAL_PREFERENCES).map(([key, {description}]) => [key, description])
  )
);

/**
 * Builder Preferences Init Service
 * Handles initialization of builder-specific preferences with default values
 */
class BuilderPreferencesInitService {
  /**
   * Initialize builder-specific preferences with default values if they don't exist
   */
  init() {
    // Initialize builder preferences with default values
    for (const [key, {value}] of Object.entries(INITIAL_PREFERENCES)) {
      if (!preferences.has(key)) {
        preferences.set(key, value);
      }
    }
  }
}

export const builderPreferencesInitService = new BuilderPreferencesInitService();
