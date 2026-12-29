const controller = require("./ui/controller");
const view = require("./ui/view");

// Break circular dependency by setting view module
controller.setViewModule(view);

exports.controller = controller;
exports.view = view;
