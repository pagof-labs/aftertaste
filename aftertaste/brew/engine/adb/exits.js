/**
 * The rules of the directions of a location status.
 * Shared by the worker and the page, so it works on plain values. Do not require entities here, or they end up in the page
 * bundles.
 */

/** An exit which requires this verb is the same as one without a verb: the player can type just the direction */
const DEFAULT_VERB = "go";

/**
 * Whether the player can fail to go in a direction, and then read its feedback: there is no exit, or it requires a verb
 * @param {number|string|null} locationId - Where it leads
 * @param {string|null} [verbText] - The canonical text of its verb
 */
const canHaveFeedback = (locationId, verbText) => !locationId || Boolean(verbText && verbText !== DEFAULT_VERB);

exports.DEFAULT_VERB = DEFAULT_VERB;
exports.canHaveFeedback = canHaveFeedback;
