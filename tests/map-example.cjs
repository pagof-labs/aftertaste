// A map with all the kinds of exits. It is also the story test-map.zip

const location = (id, layer, column, row, labels = ["initial"]) => ({
  id,
  name: id,
  layer,
  x: column * 17,
  y: row * 11,
  statuses: labels.map((label) => ({ id: label, label })),
});

const locations = [
  location("hall", 0, 0, 0),
  location("garden", 0, 0, -1, ["initial", "night"]),
  location("pond", 0, 1, -2),
  location("forest", 0, -1, -1),
  location("kitchen", 0, 1, 0, ["initial", "flooded"]),
  location("pantry", 0, 2, 0, ["initial", "open"]),
  location("boat", 0, 2, 1),
  location("library", 0, -1, 1, ["initial", "lit", "burnt", "ruined"]),
  location("gallery", 0, -1, 0),
  location("study", 0, -2, 1, ["initial", "dusty", "clean"]),
  location("island", 0, 2, -1), // no connections
  location("cellar", -1, 0, 0),
  location("cave", -1, -1, 1),
  location("crypt", -2, 0, 0),
  location("landing", 1, 0, 0),
  location("bedroom", 1, 1, 0),
  location("tower", 1, -1, 1),
  location("attic", 2, 0, 0),
];

/** An exit in some statuses of a location: all of them by default */
const exit = (from, direction, to, statuses = locations.find(({ id }) => id === from).statuses.map(({ id }) => id)) =>
  statuses.map((status) => ({ from, status, direction, to }));

const exits = [
  // straight, in all the statuses
  exit("hall", "north", "garden"),
  exit("garden", "south", "hall"),
  exit("hall", "east", "kitchen"),
  exit("kitchen", "west", "hall"),
  exit("garden", "west", "forest"),
  exit("forest", "east", "garden"),
  // from corner to corner
  exit("hall", "southwest", "library"),
  exit("library", "northeast", "hall"),
  // the way back is on an unexpected side
  exit("garden", "north", "pond"),
  exit("pond", "west", "garden"),
  // one way
  exit("pond", "south", "kitchen"),
  // only in one status, in three of four, and one way in two of three
  exit("library", "west", "study", ["lit"]),
  exit("study", "east", "library"),
  exit("library", "north", "gallery", ["lit", "burnt", "ruined"]),
  exit("gallery", "south", "library"),
  exit("study", "northeast", "gallery", ["dusty", "clean"]),
  // the same direction leads to two places, and one of the ways back has another color
  exit("kitchen", "east", "pantry", ["initial"]),
  exit("pantry", "west", "kitchen", ["open"]),
  exit("kitchen", "east", "boat", ["flooded"]),
  exit("boat", "west", "kitchen"),
  // to itself
  exit("forest", "north", "forest"),
  // up and down
  exit("hall", "up", "landing"),
  exit("landing", "down", "hall"),
  exit("landing", "up", "attic"),
  exit("attic", "down", "landing"),
  exit("hall", "down", "cellar"),
  exit("cellar", "up", "hall"),
  exit("cellar", "down", "crypt"),
  exit("crypt", "up", "cellar"),
  exit("landing", "east", "bedroom"),
  exit("bedroom", "west", "landing"),
  // up in two statuses, and down in another one
  exit("library", "up", "tower", ["lit", "burnt"]),
  exit("tower", "down", "library"),
  exit("library", "down", "cave", ["ruined"]),
  exit("cave", "up", "library"),
  // planar, but to another layer
  exit("kitchen", "south", "cellar"),
  exit("cellar", "east", "kitchen"),
].flat();

exports.exampleMap = { locations, exits, startId: "hall" };
