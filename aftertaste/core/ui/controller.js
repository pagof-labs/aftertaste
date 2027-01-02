// Import modules
const { sendToWeb, invokeWeb } = require("./ipc-communication");
const { setServices, injectServices } = require("./service-injection");
const {
  setViewModule,
  setCurrentView,
  setEnterListener,
  getCurrentView,
  getView,
} = require("./view-management");
const {
  setTerminalInputListener,
  setTerminalConfirmListener,
} = require("./terminal-listeners");
const { handleFileOpen, saveLocally, startTranscript, saveTranscript } = require("./file-operations");
const { registerViewHandlers } = require("./ipc-handlers/view-handlers");
const { registerStoryHandlers } = require("./ipc-handlers/story-handlers");
const { registerEntityHandlers } = require("./ipc-handlers/entity-handlers");
const { registerTerminalHandlers } = require("./ipc-handlers/terminal-handlers");

function initIPC(injectedServices) {
  // Initialize shared services
  setServices(injectedServices);

  // Register all IPC handlers
  registerViewHandlers(getView());
  registerStoryHandlers(injectedServices);
  registerEntityHandlers();
  registerTerminalHandlers();
}

// Re-export all public functions for backward compatibility
// Export currentView as a getter property for live access to the current value
Object.defineProperty(exports, 'currentView', {
  get: getCurrentView,
  enumerable: true,
  configurable: true
});
exports.initIPC = initIPC;
exports.handleFileOpen = handleFileOpen;
exports.saveLocally = saveLocally;
exports.startTranscript = startTranscript;
exports.saveTranscript = saveTranscript;
exports.injectServices = injectServices;
exports.sendToWeb = sendToWeb;
exports.invokeWeb = invokeWeb;
exports.setCurrentView = setCurrentView;
exports.setEnterListener = setEnterListener;
exports.setTerminalConfirmListener = setTerminalConfirmListener;
exports.setTerminalInputListener = setTerminalInputListener;
exports.setViewModule = setViewModule;
