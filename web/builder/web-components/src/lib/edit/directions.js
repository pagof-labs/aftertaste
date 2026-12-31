// The directions of an exit, as the form of a location calls them, and the words of the story which they are
export const DIRECTION_MAP = {
  NW: "northwest",
  N: "north",
  NE: "northeast",
  W: "west",
  E: "east",
  SW: "southwest",
  S: "south",
  SE: "southeast",
  U: "up",
  D: "down",
};

export const findDirectionWord = (words, name) =>
  words.find(({ type, text }) => type === "direction" && text === DIRECTION_MAP[name]);
