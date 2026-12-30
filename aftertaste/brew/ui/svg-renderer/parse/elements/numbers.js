/** The numbers of a list, with any separator: "1,2 -3.5" */
exports.parseNumbers = (value) => (value?.match(/[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/gi) ?? []).map(Number);
