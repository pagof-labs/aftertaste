/**
 * The location to show on the map, asked by what is outside it: `{ id }`, with the id as a string, or null. The map sets it
 * to null when it shows the location. Replace the object also for the same location, which is then shown again.
 */
export const mapFocus = $state({ request: null });
