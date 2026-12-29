const { Views } = require("./views");
const { mainLog, LogLevel } = require("../../brew/engine/utils/log");
const { runPlayerAction } = require("./service-injection");

// Shared state
let currentView = Views.pre_start;
let view;
let defaultEnterListener = () => {
  mainLog(LogLevel.LOWER, "defaultEnterListener");
};
let enterListener = defaultEnterListener;

function setViewModule(viewModule) {
  view = viewModule;
}

function setCurrentView(viewToSet) {
  currentView = viewToSet;
}

async function onKeypressEnter() {
  // reset before the call, because the listener may set the next one
  const listener = enterListener;
  enterListener = defaultEnterListener;
  await runPlayerAction(listener);
}

function setEnterListener(listener) {
  enterListener = listener;
}

function getCurrentView() {
  return currentView;
}

function getView() {
  return view;
}

exports.setViewModule = setViewModule;
exports.setCurrentView = setCurrentView;
exports.onKeypressEnter = onKeypressEnter;
exports.setEnterListener = setEnterListener;
exports.getCurrentView = getCurrentView;
exports.getView = getView;

