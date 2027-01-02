const { i18n, DEFAULT_LOCALE } = require("../../i18n");
const { ADB } = require("../../../adb/adb");
const story = require("../../../brew/engine/game/story");
const { loadUnifiedZip } = require("../zip-loader");
const { createStoryZip, readImages, readImage, countOtherImages } = require("../story-zip");
const { Views } = require("../views");
const { fetchAllEntities } = require("./entity-handlers");
const history = require("./history");
const { onStory } = require("./story-queue");
const { TextGroup } = require("../../../brew/engine/adb/entities/text-group");
const { Text } = require("../../../brew/engine/adb/entities/text");
const { Location } = require("../../../brew/engine/adb/entities/location");
const { LocationStatus } = require("../../../brew/engine/adb/entities/location-status");
const { Character } = require("../../../brew/engine/adb/entities/character");
const { CharacterStatus } = require("../../../brew/engine/adb/entities/character-status");
const { Thing } = require("../../../brew/engine/adb/entities/thing");
const { ThingStatus } = require("../../../brew/engine/adb/entities/thing-status");
const { KIND_FLAGS } = require("../../../brew/engine/adb/word-kinds");
const { Word, WordType } = require("../../../brew/engine/adb/entities/word");
const { EntityFolder } = require("../../../brew/engine/adb/entities/entity-folder");
const { StoryDescriptor, StoryRefId } = require("../../../brew/engine/game/story-descriptor");
const reservedWords = require("../../../brew/engine/archiving/loader/reserved-words");
const { normalizeChanceMax } = require("../../../brew/engine/utils/random-numbers");
const { normalizeStatusLine } = require("../../../brew/engine/utils/status-line");
const { normalizeStyle } = require("../../../brew/engine/utils/story-style");
const { updateLocationPositions } = require("./entities/location-positions");

/** The word of the name of an entity of a new story */
function addNameWord(kind, text) {
  const word = Word.create({ text, type: WordType.name, [KIND_FLAGS[kind]]: true, protected: true });
  word.setCanonical(word);
}

/** What the user reads when the change is undone. A form can change many fields together */
function getStoryChangeLabel(data) {
  const fields = Object.keys(data);
  if (fields.length === 1 && fields[0] === "locale") return "language of the story";
  if (fields.length === 1 && fields[0] === "mainCharacterName") return "main character";
  if (fields.length === 1 && fields[0] === "style") return "style of the story";
  return "data of the story";
}

function registerStoryHandlers(services) {
  // from game / builder view
  // For the builder, returns everything it shows: the rows of each entity type, and `story`
  onStory("load-memory-zip", async (data, view) => {
    await loadUnifiedZip(data, view, services);
    history.clear();
    if (view !== Views.builder) return;
    updateLocationPositions(); // the older files have no positions
    return { ...fetchAllEntities(), story: story.getInfo() };
  });

  // from builder view
  onStory("fetch-story", () => story.getInfo());

  // from builder view
  // Returns the zip as an ArrayBuffer
  onStory("save-story-zip", async () => {
    if (!story.descriptor) throw new Error("No story is currently loaded");
    if (!story.descriptor.refId?.artifactId) throw new Error("Story descriptor is missing artifact id");
    return createStoryZip(story.saveInfo(), await readImages());
  });

  // from builder view
  // They return what changed, or null if there is nothing to do: see history.js
  onStory("undo", () => history.undo());
  onStory("redo", () => history.redo());

  // from builder view
  onStory("reload-reserved-words", () => reservedWords.init());

  // from builder view
  // Returns the zip of the new story, which the page must load. The open story does not change.
  // `chanceMax` is the maximum of the variable `chance`, and the default one if it is missing.
  // `style` is its style: see story-style.js
  onStory("create-new-story", async ({ chanceMax, style } = {}) => {
    const previousData = ADB._d;
    const previousStory = { ...story };
    let saveInfo;
    // nothing here can be asynchronous, because meanwhile the new story takes the place of the open one
    try {
      ADB._d = ADB.createEmptyData();
      story.clear();
      i18n.combinedLocale = story.locale;

      reservedWords.load();

      // Create folders
      for (const path of ["characters", "locations", "things"]) EntityFolder.findOrCreateByPath(path);

      // Create placeholder entities
      // 1. TextGroup "intro" with one Text entry
      const introTextGroup = TextGroup.create({
        name: "intro"
      });
      
      const introText = Text.create({
        text: "Welcome to your new story!",
        position: 0
      });
      introText.setTextGroup(introTextGroup);

      // 2. Location "start" with initial status in "locations" folder
      const startLocation = Location.create({
        name: "start",
        protected: false,
        folder: "locations"
      });

      const startLocationStatus = LocationStatus.create({
        label: "initial",
        description: "You are at the start of your adventure."
      });
      startLocationStatus.setLocation(startLocation);
      startLocation.setStatus(startLocationStatus);

      addNameWord("location", startLocation.name);

      // 3. Character "hero" at "start" location with initial status in "characters" folder
      const heroCharacter = Character.create({
        name: "hero",
        visible: false,
        folder: "characters"
      });

      // Set location
      heroCharacter.setLocation(startLocation);

      // Create initial status for character with placeholder brief and description
      const heroCharacterStatus = CharacterStatus.create({
        label: "initial",
        brief: "A brave adventurer ready for the journey ahead.",
        description: "You are a hero embarking on an epic adventure. The world awaits your exploration."
      });
      heroCharacterStatus.setCharacter(heroCharacter);
      heroCharacter.setStatus(heroCharacterStatus);

      // Create inventory location
      heroCharacter.setInventoryLocation();

      addNameWord("character", heroCharacter.name);

      // 4. Thing "can of beer" at "start" location with initial status in "things" folder
      const beer = Thing.create({
        name: "can of beer",
        visible: true,
        takeable: true,
        droppable: true,
        plural: false,
        folder: "things"
      });
      beer.setLocation(startLocation);

      const beerStatus = ThingStatus.create({
        label: "initial",
        description: "A beer can with an image of a mug-shaped face printed on it."
      });
      beerStatus.setThing(beer);
      beer.setStatus(beerStatus);

      addNameWord("thing", beer.name);

      // Create StoryDescriptor
      const artifactId = "new-story";
      const storyRefId = new StoryRefId(artifactId, 1);
      const storyDescriptor = new StoryDescriptor(
        storyRefId,
        "1.0.0",
        "New Story",
        "",
        "Unknown"
      );

      // Set story properties
      story.descriptor = storyDescriptor;
      story.introId = introTextGroup.id;
      story.intro = [introText.text];
      story.mainCharacterName = heroCharacter.name;
      story.chanceMax = normalizeChanceMax(chanceMax);
      story.style = normalizeStyle(style);

      saveInfo = story.saveInfo();
    } finally {
      ADB._d = previousData;
      Object.assign(story, previousStory);
      i18n.combinedLocale = story.locale ?? DEFAULT_LOCALE;
    }
    return createStoryZip(saveInfo);
  });

  // from builder view
  // Changes only the fields which are present
  onStory("update-story-descriptor", (data) => {
    const current = story.descriptor;
    if (!current) throw new Error("No story is currently loaded");

    return history.runChange(getStoryChangeLabel(data), () => {
      if (data.mainCharacterName !== undefined) {
        const character = Character.findByName(data.mainCharacterName);
        if (!character) throw new Error(`Character '${data.mainCharacterName}' not found`);
        story.mainCharacterName = character.name;
      }
      story.descriptor = new StoryDescriptor(
        new StoryRefId(data.artifactId ?? current.refId.artifactId, data.saveVersion ?? current.refId.saveVersion),
        data.version ?? current.version,
        data.title ?? current.title,
        data.subtitle ?? current.subtitle,
        data.author ?? current.author,
        data.locale ?? current.locale
      );
      if (data.introId !== undefined) story.introId = data.introId;
      if (data.statusLine !== undefined) story.statusLine = normalizeStatusLine(data.statusLine);
      if (data.style !== undefined) story.style = normalizeStyle(data.style);

      if (story.descriptor.locale !== current.locale) {
        story.locale = story.descriptor.locale;
        i18n.combinedLocale = story.locale;
        // the page must fetch the words again
        reservedWords.load();
      }
    });
  });

  // from builder view
  // Returns the image as a data URL, or null if there is none with this name, which has no extension
  onStory("fetch-image-file", readImage);

  // from builder view
  // Returns how many images are not SVG
  onStory("count-other-images", countOtherImages);
}

exports.registerStoryHandlers = registerStoryHandlers;
