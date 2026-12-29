const { DEFAULT_LOCALE } = require("../../../core/i18n");

class StoryRefId {
  artifactId;
  saveVersion;

  constructor(artifactId, saveVersion) {
    this.artifactId = artifactId;
    this.saveVersion = saveVersion;
  }

  equals(other) {
    return this.artifactId == other.artifactId && this.saveVersion == other.saveVersion;
  }

  toString() {
    return `${this.artifactId}-${this.saveVersion}`;
  }
}

class StoryDescriptor {
  refId;
  version;
  title;
  subtitle;
  author;
  locale;

  constructor(refId, version, title, subtitle, author, locale) {
    this.refId = refId;
    this.version = version;
    this.title = title;
    this.subtitle = subtitle;
    this.author = author;
    this.locale = locale?.trim() || DEFAULT_LOCALE;
  }

  equals(other) {
    return JSON.stringify(this) == JSON.stringify(other);
  }

  isCompatible(storyRefId) {
    return this.refId.equals(storyRefId);
  }
}

exports.StoryRefId = StoryRefId;
exports.StoryDescriptor = StoryDescriptor;
