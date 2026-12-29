const story = require("../story");
const { deltas } = require("../../../../core/deltas");
const { mainLog, LogLevel } = require("../../utils/log");
const { i18n } = require("../../../../core/i18n");
const knowledge = require("../../processing/parsing/knowledge");
const { FILE_FORMAT } = require("../story-save-info");
const { StoryRefId } = require("../story-descriptor");

module.exports = class SaveGame {
  static saveFileContents() {
    return JSON.stringify(
      {
        format: FILE_FORMAT,
        storyDescriptor: story.descriptor,
        deltas: deltas.deltas,
        stats: story.stats,
        knowledge: knowledge.save(),
      },
      null,
      2
    );
  }

  static checkSaveGameCompatible(fileContents, storyDescriptor) {
    var contents = JSON.parse(fileContents);
    if (contents.format !== FILE_FORMAT) throw new Error(i18n.__("old_save_file"));
    if (!storyDescriptor.isCompatible(contents.storyDescriptor.refId)) {
      let refId = new StoryRefId(contents.storyDescriptor.refId.artifactId, contents.storyDescriptor.refId.saveVersion);
      throw new Error(i18n.__("incompatible_save_file", refId.toString(), storyDescriptor.refId.toString()));
    }
  }

  static loadFromFile(fileContents) {
    var contents = JSON.parse(fileContents);
    deltas.setAll(contents.deltas);
    story.applyDeltas();
    story.loadStats(contents.stats);
    knowledge.load(contents.knowledge);
  }
};
