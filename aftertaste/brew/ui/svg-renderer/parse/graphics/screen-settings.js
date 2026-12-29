const ResizeMode = Object.freeze({
  STRETCH: 0,
  FIT_WIDTH: 1,
  FIT_HEIGHT: 2,
  CONTAIN: 3,
  COVER: 4,
});

const ScreenSettings = Object.freeze({
  OX: 0,
  OY: 0,
  LX: 400,
  LY: 225,
  RESIZE: ResizeMode.CONTAIN,
});

exports.ResizeMode = ResizeMode;
exports.ScreenSettings = ScreenSettings;
