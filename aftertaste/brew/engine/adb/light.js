/**
 * What the statuses say about the light, shared by the worker and the page. It works on plain rows: do not require entities here,
 * or they end up in the page bundles. Whether the player can see is in game/darkness.js.
 *
 * `LocationStatus.dark`, `ThingStatus.light` and `CharacterStatus.light` are true, false, or null, which inherits from the initial
 * status. There it means false.
 */

/** Whether a location needs a light in this status. `initialStatus` is the one from which it inherits, if it is another one */
const isStatusDark = (status, initialStatus = null) => status?.dark ?? initialStatus?.dark ?? false;

/** Whether a thing or a character gives light in this status */
const givesLight = (status, initialStatus = null) => status?.light ?? initialStatus?.light ?? false;

/** What the author wrote for who is there without a light, or null for the text of the engine */
const getDarkDescription = (status, initialStatus = null) =>
  status?.darkDescription?.trim() || initialStatus?.darkDescription?.trim() || null;

exports.isStatusDark = isStatusDark;
exports.givesLight = givesLight;
exports.getDarkDescription = getDarkDescription;
