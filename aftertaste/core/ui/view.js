const { mainLog, LogLevel } = require("../../brew/engine/utils/log");
const terminal = require("../../brew/ui/terminal");
const { Views } = require("./views");
const { setCurrentView, sendToWeb } = require("./controller");
const { runPlayerAction } = require("./service-injection");

let _viewsMap = {};

///////////////////////////////////////////////////////////////////////////////

class StartView {
  async onOpen() {
    mainLog(LogLevel.LOWER, "open Start view");
    // NOP
  }

  async onStart() {
    mainLog(LogLevel.LOWER, "start Start view");
    // NOP
  }

  async onClose() {
    mainLog(LogLevel.LOWER, "close Start view");
    // NOP
  }
}
_viewsMap[Views.start] = new StartView();

///////////////////////////////////////////////////////////////////////////////

class TerminalView {
  async onOpen() {
    mainLog(LogLevel.LOWER, "open Terminal view");
    // before anything is printed
    await terminal.showStyle();
    await terminal.removeTopImage();
    await terminal.closeInput();
    await terminal.clearHistory();
    await terminal.clearStatusLine();
    await terminal.loading();
  }

  async onStart() {
    mainLog(LogLevel.LOWER, "start Terminal view");
    //
    await terminal.prelude();
  }

  async onClose() {
    mainLog(LogLevel.LOWER, "close Terminal view");
    //
    await terminal.removeTopImage();
    await terminal.closeInput();
    await terminal.clearHistory();
    await terminal.clearStatusLine();
    await terminal.clearStyle();
  }
}
_viewsMap[Views.terminal] = new TerminalView();

///////////////////////////////////////////////////////////////////////////////

class BuilderView {
  async onOpen() {
    mainLog(LogLevel.LOWER, "open Builder view");
    // NOP
  }

  async onStart() {
    mainLog(LogLevel.LOWER, "start Builder view");
    // NOP
  }

  async onClose() {
    mainLog(LogLevel.LOWER, "close Builder view");
    // NOP
  }
}
_viewsMap[Views.builder] = new BuilderView();

///////////////////////////////////////////////////////////////////////////////

let _currentView = null;

/** Set active viewport view ( start | terminal | builder ) */
async function openView(view, send = true) {
  _currentView = _viewsMap[view];
  _openView(view, send);
  await _currentView.onOpen();
}

/** Starts the active view. It does not wait for the end, because the terminal prints the intro slowly */
function viewStart() {
  const view = _currentView;
  runPlayerAction(() => view.onStart());
}

/** Close active viewport view ( terminal | builder ) and switch to start view */
async function closeView(send = true) {
  _openView(Views.start, send);
  await _currentView.onClose();
  _currentView = _viewsMap[Views.start];
  await _currentView.onOpen();
}

/** Set active viewport view ( start | terminal | builder ) */
function _openView(view, send = true) {
  setCurrentView(view);
  if (send) {
    sendToWeb("set-current-view", view);
  }
}

exports.openView = openView;
exports.viewStart = viewStart;
exports.closeView = closeView;
