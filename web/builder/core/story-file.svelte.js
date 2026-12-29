/**
 * The zip of the open story: its name, or null if the story is new, and its handle, to write in it again. The handle is null
 * also if the browser gave no access to the file. Replace the properties, not the object
 */
export const storyFile = $state({ name: null, handle: null });
