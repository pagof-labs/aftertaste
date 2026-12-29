/**
 * Reactive Preferences Utility
 * 
 * Provides a centralized way to create reactive preference state that automatically
 * updates when preferences change.
 * 
 * Usage pattern for future components:
 * 
 *   import { createReactivePreference } from './preferences-reactive.js';
 *   import { onMount } from 'svelte';
 * 
 *   let myPreference = $state(false);
 * 
 *   const myPref = createReactivePreference(
 *     "preference.key",
 *     defaultValue,
 *     (value) => { myPreference = value; }
 *   );
 * 
 *   onMount(() => {
 *     myPref.setup();
 *     return () => myPref.cleanup();
 *   });
 * 
 * The utility handles:
 * - Initial preference loading
 * - Event listener setup/cleanup
 * - Automatic updates when preferences change
 */

import * as preferences from '../../../../common/preferences.js';

/**
 * Create a reactive preference state that updates when the preference changes
 * @param {string} key - Preference key to watch
 * @param {*} defaultValue - Default value if preference doesn't exist
 * @param {Function} setState - Function to update the component's state (from $state)
 * @returns {Object} Object with setup and cleanup functions
 */
export function createReactivePreference(key, defaultValue, setState) {
  if (!setState || typeof setState !== 'function') {
    throw new Error('createReactivePreference requires a setState function (from $state)');
  }

  // Load initial value
  function loadPreference() {
    setState(preferences.get(key, defaultValue));
  }

  // Handle preference change events
  function handlePreferenceChange(event) {
    if (event.detail && event.detail.key === key) {
      const newValue = event.detail.value !== undefined ? event.detail.value : defaultValue;
      setState(newValue);
    }
  }

  // Setup: load initial value and add event listener
  function setup() {
    loadPreference();
    
    if (typeof window !== "undefined") {
      window.addEventListener(preferences.PREFERENCE_CHANGE_EVENT, handlePreferenceChange);
    }
  }

  // Cleanup: remove event listener
  function cleanup() {
    if (typeof window !== "undefined") {
      window.removeEventListener(preferences.PREFERENCE_CHANGE_EVENT, handlePreferenceChange);
    }
  }

  return {
    setup,
    cleanup,
    // Expose load function for manual refresh if needed
    load: loadPreference
  };
}

