const { mainLog, LogLevel } = require("../../brew/engine/utils/log");

// Shared services state - will be set by controller
let services;

function setServices(injectedServices) {
  services = injectedServices;
}

async function injectServices(callback) {
  await inject(callback, services);
}

async function inject(callback, ...injects) {
  await callback(...injects);
}

/** Runs what follows an input of the player. If it fails, the player gets an error and the prompt back */
async function runPlayerAction(action) {
  try {
    await action();
  } catch (error) {
    mainLog(LogLevel.ERROR, "Error in a player action:", error);
    await services.terminal.recover();
  }
}

exports.setServices = setServices;
exports.injectServices = injectServices;
exports.inject = inject;
exports.runPlayerAction = runPlayerAction;

