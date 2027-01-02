const { i18n } = require("../../../core/i18n");
const {
  sendToWeb,
  setEnterListener,
  setTerminalConfirmListener,
  handleFileOpen,
  saveLocally,
  startTranscript,
  saveTranscript,
} = require("../../../core/ui/controller");
const { gamePrints, gameWaits, hasPauses } = require("../../../core/ui/game-watch");
const { isDark } = require("../../engine/game/darkness");
const story = require("../../engine/game/story");
const { fillValues } = require("../../engine/game/story-texts");
const knowledge = require("../../engine/processing/parsing/knowledge");
const { mainLog, LogLevel } = require("../../engine/utils/log");
const { loadRenderer } = require("../svg-renderer/load-renderer");
const { PixelBatch } = require("../svg-renderer/pixel-batch");
const { findImages } = require("../../engine/utils/file-finders");
const { mapStatusLine } = require("../../engine/utils/status-line");
const { resolveStyle } = require("../../engine/utils/story-style");
const { getStatusImageName } = require("../../engine/utils/image-names");

const NBSP = "\u00a0";

module.exports = class TerminalBase {
  async skip(lines = 1) {
    for (let i = 0; i < lines; i++) {
      await this.print(NBSP);
    }
  }

  async pull(lines = 1) {
    sendToWeb("terminal-pull", lines);
  }

  /** Texts are plain: the page keeps their spaces and line breaks, and shows any markup as it is written */
  async print(text, classes = null) {
    // not trimEnd(), which would remove the non-breaking spaces of the empty lines
    const trimmed = String(text ?? "").replace(/[ \r\n]+$/, "");
    sendToWeb("terminal-print", trimmed, classes);
    gamePrints(trimmed);
  }

  async primary(text) {
    await this.print(text, ["text-primary"]);
  }

  async secondary(text) {
    await this.print(text, ["text-secondary"]);
  }

  async hilight(text) {
    await this.print(text, ["text-light"]);
  }

  async info(text) {
    await this.print(text, ["text-info"]);
  }

  async success(text) {
    await this.print(text, ["text-success"]);
  }

  async error(text) {
    await this.print(text, ["text-danger"]);
  }

  async separator() {
    await this.print(this._separatorString(), ["text-light", "fixed-width"]);
  }

  _separatorString() {
    return "~ ".repeat(62).trim();
  }

  async confirm(question, then) {
    setTerminalConfirmListener(then);
    sendToWeb("terminal-confirm", question);
  }

  async pressEnter(then) {
    setEnterListener(then);
    sendToWeb("terminal-press-enter");
    gameWaits("enter");
  }

  /** @param {boolean} [isRequired] - Waits also if the game has no pauses */
  async pressEnterTo(then, action, isRequired = false) {
    if (!isRequired && !hasPauses()) {
      // as many lines as below, because the listeners remove them
      await this.skip(3);
      await then();
      return;
    }
    await this.skip(1);
    await this.hilight(i18n.__("press_enter_to", action));
    await this.skip(1);
    await this.pressEnter(then);
  }

  async pressEnterToContinue(then) {
    await this.pressEnterTo(then, i18n.__("continue"));
  }

  /** Shows the status line of the story with the current values, or hides it if the story has none */
  async showStatusLine() {
    const statusLine = mapStatusLine(story.statusLine, fillValues);
    const texts = Object.values(statusLine);
    for (const text of texts) knowledge.read(text);
    // not with print: it is not a part of the answer to a command
    sendToWeb("terminal-status-line", texts.length > 0 ? statusLine : null);
  }

  async clearStatusLine() {
    sendToWeb("terminal-status-line", null);
  }

  /** The page shows the style of the story until the view is closed */
  async showStyle() {
    sendToWeb("story-style", story.style);
  }

  async clearStyle() {
    sendToWeb("story-style", null);
  }

  async openInput() {
    await this.removeOldImage();
    await this.showStatusLine();
    sendToWeb("terminal-open-input", i18n.__("your_action"));
    gameWaits("prompt");
  }

  async closeInput() {
    sendToWeb("terminal-close-input");
  }

  imgSeen = [];
  // whether the picture was drawn before the last command
  isImageOld = false;
  async printLocationImage(location) {
    this.isImageOld = false;
    if (isDark(location)) return this.removeTopImage();
    const status = location.getStatus();
    let imgFile = await this.getLocationStatusImage(location.name, status.label);
    const initial = status.noImage ? null : status.getInitialStatus();
    if (!imgFile && initial) imgFile = await this.getLocationStatusImage(location.name, initial.label);
    if (imgFile) {
      const withDelay = hasPauses() && !this.imgSeen.includes(imgFile.path);
      const { isPixelated, colors } = resolveStyle(story.style);
      if (isPixelated && imgFile.isSvg) {
        let rasterize;
        try {
          rasterize = loadRenderer();
        } catch (error) {
          // the game can go on without the picture
          mainLog(LogLevel.ERROR, "Unable to load the renderer of the SVG images:", error);
          return this.removeTopImage();
        }
        sendToWeb("clear-picture-canvas");
        sendToWeb("show-picture-canvas");
        const batch = new PixelBatch((pixels) => sendToWeb("put-picture-canvas-pixels", pixels), withDelay);
        await rasterize(imgFile, (x, y, color) => batch.put(x, y, color), colors.pictureLines);
        batch.flush();
      } else {
        sendToWeb("show-picture", await imgFile.loadDataUrl());
      }
      this.imgSeen.push(imgFile.path);
    } else {
      await this.removeTopImage();
    }
  }

  async removeTopImage() {
    this.isImageOld = false;
    sendToWeb("hide-picture");
  }

  /** Leaves more room to the texts, unless the last command drew the picture. Not before, or it would flicker */
  async removeOldImage() {
    if (this.isImageOld) await this.removeTopImage();
  }

  async getLocationStatusImage(locationName, statusLabel) {
    const imgFiles = await findImages(getStatusImageName(locationName, statusLabel));
    if (imgFiles.length > 0) {
      return imgFiles[0];
    }
    return null;
  }

  async openAlert(message) {
    sendToWeb("open-alert", message);
  }

  async clearHistory() {
    sendToWeb("terminal-clear");
  }

  async chooseOpenFile(then) {
    return handleFileOpen(then);
  }

  async saveLocally(contents, then) {
    return saveLocally(story.descriptor.refId.artifactId, contents, then);
  }

  /** The page forgets the transcript of the story which was open before */
  async startTranscript() {
    startTranscript(story.descriptor);
  }

  async saveTranscript(then) {
    return saveTranscript(then);
  }
};
