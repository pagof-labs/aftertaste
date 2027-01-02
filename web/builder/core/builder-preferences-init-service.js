import { DEFAULT_CHANCE_MAX, isChanceMaxValid } from "../../../aftertaste/brew/engine/utils/random-numbers.js";
import { DEFAULT_FONT, DEFAULT_THEME, FONTS } from "../../../aftertaste/brew/engine/utils/story-style.js";
import { ownThemes } from "./own-themes.svelte.js";
import * as preferences from "../../common/preferences.js";

// The hints are shown under the descriptions, to explain what is not evident.
// A preference is a switch, unless it has `getOptions`, which returns [{ value, label }], or `isValid` and `error`: then it is a
// whole number
const INITIAL_PREFERENCES = Object.freeze({
  "builder.show-distant-layers": {
    value: false,
    description: "Show two layers above and below in the location map, instead of one",
    hint: 'They are faded, and visible only while "Other layers" is on at the top of the map.',
  },
  "builder.auto-save-reverse-directions": {
    value: true,
    description: "Auto-add reverse directions in a location status",
    hint: "For example, an exit to the north also creates the one which leads back south, replacing any other exit there. Changing or removing an exit updates its way back too.",
  },
  "builder.show-inventory-locations": {
    value: false,
    description: "Show the hidden locations in the builder",
    hint: "Each character has one for what they carry, the inventory, and each container, such as a chest or a table, has one for what is in it or on it. They are listed only in the folders, never on the map.",
  },
  "builder.show-reserved-words": {
    value: false,
    description: "Show reserved words in the builder",
    hint: "These are the words which all the stories have, such as the commands, the directions and the basic verbs. They are gray.",
  },
  "builder.show-protected-words": {
    value: false,
    description: "Always show protected words in the builder",
    hint: "The names of the locations, things and characters are protected. Those which you also added as synonyms of other names are shown in any case.",
  },
  "builder.chance-max": {
    value: DEFAULT_CHANCE_MAX,
    description: "Maximum of the variable chance in the new stories",
    hint: "It is a random number from 1 to this maximum. To change it in the open story, edit its variable chance.",
    isValid: isChanceMaxValid,
    error: "A whole number is required, at least 2",
  },
  "builder.game-font": {
    value: DEFAULT_FONT,
    description: "Font of the new stories",
    hint: "To change it in the open story, edit the story.",
    getOptions: () => Object.entries(FONTS).map(([value, { label }]) => ({ value, label })),
    isValid: (value) => typeof value === "string" && Object.hasOwn(FONTS, value),
  },
  "builder.game-theme": {
    value: DEFAULT_THEME,
    description: "Color theme of the new stories",
    hint: "The colors of the game. To change it in the open story, edit the story. In \"Manage themes\" you can see all of them, and create your own.",
    getOptions: () => ownThemes.options,
    isValid: (value) => ownThemes.isPreferenceValid(value),
  },
});

// Export the texts for use in UI components: { [key]: { description, hint, isValid?, error?, getOptions? } }
export const PREFERENCE_TEXTS = Object.freeze(
  Object.fromEntries(
    Object.entries(INITIAL_PREFERENCES).map(([key, { value, ...texts }]) => [key, texts])
  )
);

/**
 * Builder Preferences Init Service
 * Handles initialization of builder-specific preferences with default values
 */
class BuilderPreferencesInitService {
  /**
   * Initialize builder-specific preferences with default values if they don't exist, or if they are wrong
   */
  init() {
    // Initialize builder preferences with default values
    for (const [key, { value, isValid }] of Object.entries(INITIAL_PREFERENCES)) {
      if (!preferences.has(key) || (isValid && !isValid(preferences.get(key)))) {
        preferences.set(key, value);
      }
    }
  }
}

export const builderPreferencesInitService = new BuilderPreferencesInitService();
