const { ScreenSettings, ResizeMode } = require("./screen-settings");

exports.GraphCoords = class {
  x;
  y;

  constructor(svgData, x, y) {
    switch (ScreenSettings.RESIZE) {
      case ResizeMode.STRETCH:
        var scaleX = ScreenSettings.LX / svgData.LX;
        var scaleY = ScreenSettings.LY / svgData.LY;
        break;

      case ResizeMode.FIT_WIDTH:
        var scaleX = ScreenSettings.LX / svgData.LX;
        var scaleY = scaleX;
        break;

      case ResizeMode.FIT_HEIGHT:
        var scaleY = ScreenSettings.LY / svgData.LY;
        var scaleX = scaleY;
        break;

      case ResizeMode.CONTAIN:
        var scaleX = Math.min(ScreenSettings.LX / svgData.LX, ScreenSettings.LY / svgData.LY);
        var scaleY = scaleX;
        break;

      case ResizeMode.COVER:
        var scaleX = Math.max(ScreenSettings.LX / svgData.LX, ScreenSettings.LY / svgData.LY);
        var scaleY = scaleX;
        break;
    }

    this.x = ScreenSettings.OX + Math.round((x - svgData.OX - svgData.LX / 2) * scaleX + ScreenSettings.LX / 2);
    this.y = ScreenSettings.OY + Math.round((y - svgData.OY - svgData.LY / 2) * scaleY + ScreenSettings.LY / 2);
  }
};
