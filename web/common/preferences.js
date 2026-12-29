/**
 * Preferences System - localStorage-based persistent settings
 * 
 * This module provides a simple preferences system that persists to localStorage.
 * Preferences are stored as a single JSON object under the key "aftertaste-preferences".
 * 
 * Usage:
 *   import * as preferences from "./common/preferences.js";
 *   preferences.set("theme", "dark");
 *   const theme = preferences.get("theme", "light");
 *   const allPrefs = preferences.getAll();
 *   const exists = preferences.has("theme");
 * 
 * The engine cannot read them: it runs in a worker, which has no localStorage.
 * 
 * Supported value types: Any JSON-serializable value (strings, numbers, booleans, objects, arrays)
 * Storage location: localStorage (browser) under key "aftertaste-preferences"
 */

import { webLog, LogLevel } from "../../aftertaste/brew/engine/utils/log.js";

const STORAGE_KEY = "aftertaste-preferences";
export const PREFERENCE_CHANGE_EVENT = "aftertaste-preference-changed";

/**
 * Dispatch a preference change event
 * @param {string} key - Preference key that changed
 * @param {*} value - New value
 */
function _dispatchChangeEvent(key, value) {
  if (typeof window !== "undefined") {
    const event = new CustomEvent(PREFERENCE_CHANGE_EVENT, {
      detail: { key, value }
    });
    window.dispatchEvent(event);
  }
}

/**
 * Get all preferences from localStorage
 * @returns {Object} All preferences as an object
 */
function _getAll() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      return {};
    }
    return JSON.parse(stored);
  } catch (error) {
    webLog(LogLevel.ERROR, "Failed to read preferences from localStorage:", error);
    return {};
  }
}

/**
 * Save all preferences to localStorage
 * @param {Object} prefs - Preferences object to save
 */
function _saveAll(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch (error) {
    if (error.name === 'QuotaExceededError') {
      webLog(LogLevel.ERROR, "localStorage quota exceeded when saving preferences");
      throw new Error("Storage quota exceeded. Please clear some preferences.");
    }
    webLog(LogLevel.ERROR, "Failed to save preferences to localStorage:", error);
    throw error;
  }
}

/**
 * Get a preference value by key
 * @param {string} key - Preference key
 * @param {*} defaultValue - Default value to return if key doesn't exist
 * @returns {*} Preference value or defaultValue
 */
export function get(key, defaultValue = null) {
  if (!key || typeof key !== 'string') {
    throw new Error("Preference key must be a non-empty string");
  }
  
  const prefs = _getAll();
  return prefs.hasOwnProperty(key) ? prefs[key] : defaultValue;
}

/**
 * Set a preference value
 * @param {string} key - Preference key
 * @param {*} value - Value to store (must be JSON-serializable)
 */
export function set(key, value) {
  if (!key || typeof key !== 'string') {
    throw new Error("Preference key must be a non-empty string");
  }
  
  try {
    // Validate that value is JSON-serializable
    JSON.stringify(value);
  } catch (error) {
    throw new Error(`Preference value must be JSON-serializable: ${error.message}`);
  }
  
  const prefs = _getAll();
  const oldValue = prefs[key];
  prefs[key] = value;
  _saveAll(prefs);
  
  // Dispatch change event if value actually changed
  if (prefs[key] !== oldValue) {
    _dispatchChangeEvent(key, value);
  }
}

/**
 * Get all preferences
 * @returns {Object} All preferences as an object
 */
export function getAll() {
  return { ..._getAll() };
}

/**
 * Check if a preference key exists
 * @param {string} key - Preference key to check
 * @returns {boolean} True if the key exists, false otherwise
 */
export function has(key) {
  if (!key || typeof key !== 'string') {
    throw new Error("Preference key must be a non-empty string");
  }
  
  const prefs = _getAll();
  return prefs.hasOwnProperty(key);
}
