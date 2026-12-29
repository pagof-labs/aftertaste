class LogLevelClass {
  level;

  constructor(level) {
    this.level = level;
  }

  static LOWEST = 5;
  static LOWER = 5;
  static LOW = 4;
  static NORMAL = 3;
  static HIGH = 2;
  static WARNING = 1;
  static ERROR = 0;

  static stringsByLevel = {
    6: "LOWEST",
    5: "LOWER",
    4: "LOW",
    3: "NORMAL",
    2: "HIGH",
    1: "WARNING",
    0: "ERROR",
  };

  toString() {
    return LogLevelClass.stringsByLevel[this.level];
  }
}

const LogLevel = Object.freeze({
  LOWEST: new LogLevelClass(LogLevelClass.LOWEST),
  LOWER: new LogLevelClass(LogLevelClass.LOWER),
  LOW: new LogLevelClass(LogLevelClass.LOW),
  NORMAL: new LogLevelClass(LogLevelClass.NORMAL),
  HIGH: new LogLevelClass(LogLevelClass.HIGH),
  WARNING: new LogLevelClass(LogLevelClass.WARNING),
  ERROR: new LogLevelClass(LogLevelClass.ERROR),
});

let logLevel = LogLevel.NORMAL;

function setLogLevel(logLevelToSet) {
  if (typeof logLevelToSet === "string" || logLevelToSet instanceof String) {
    logLevelToSet = LogLevel[logLevelToSet];
  }
  logLevel = logLevelToSet;
  console.log(`Log level set to ${logLevel.toString()}`);
}

function _log(...values) {
  let reqLevel = LogLevel.NORMAL;

  if (values[0] instanceof LogLevelClass) {
    reqLevel = values.shift();
  }

  if (logLevel.level >= reqLevel.level) {
    if (reqLevel == LogLevel.WARNING) {
      console.warn(...values);
    } else if (reqLevel == LogLevel.ERROR) {
      console.error(...values);
    } else {
      console.log(...values);
    }
  }
}

function _colorLog(env, color, ...values) {
  if (values[0] instanceof LogLevelClass) {
    var reqLevel = values.shift();
  }
  values.unshift(`color: ${color}; font-weight: bold;`);
  values.unshift(`%c[${env}]`);
  if (reqLevel) {
    values.unshift(reqLevel);
  }
  _log(...values);
}

function commonLog(...values) {
  _colorLog("common", "brown", ...values);
}

function mainLog(...values) {
  _colorLog("main", "deepskyblue", ...values);
}

function webLog(...values) {
  _colorLog("web", "hotpink", ...values);
}

exports.LogLevel = LogLevel;
exports.setLogLevel = setLogLevel;
exports.commonLog = commonLog;
exports.mainLog = mainLog;
exports.webLog = webLog;
