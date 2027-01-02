// What comes before the name of a thing in the lists of the game: "a lamp, an amulet, some water". Shared by the worker and the
// page

/** "a" or "an". Only from the first letter: the author writes the article of "hour" or "unicorn" */
const getAutomaticArticle = (name) => (/^[aeiou]/i.test(name) ? "an" : "a");

/** The article or quantifier to save */
const normalizeArticle = (article) => (article ?? "").replace(/\s+/g, " ").trim();

/**
 * The name of a thing in a list
 * @param {{ article?: string|null, noArticle?: boolean, plural?: boolean }} thing - Without an `article` it is automatic
 * @param {string} name
 * @param {boolean} [isJapanese] - Then there is no automatic article, and no space after that of the author
 */
function addArticle({ article, noArticle, plural }, name, isJapanese = false) {
  if (noArticle) return name;
  const text = normalizeArticle(article) || (plural || isJapanese ? "" : getAutomaticArticle(name));
  return text ? text + (isJapanese ? "" : " ") + name : name;
}

exports.normalizeArticle = normalizeArticle;
exports.addArticle = addArticle;
