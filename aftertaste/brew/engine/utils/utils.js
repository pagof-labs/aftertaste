exports.isObject = (x) => {
  return typeof x === "object" && !Array.isArray(x) && x !== null;
};

exports.ucFirst = (str) => {
  return str.substring(0, 1).toUpperCase() + str.substring(1);
};

exports.delay = (ms) => {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
};
