/**
 * Table of the consequence entity types, shared by the worker and the page.
 * Plain data only: do not require entities here, or they end up in the page bundles.
 *
 * Types are named {complement}[-{supplement}]-on-{target}, or zero-{owner}-on-{target}:
 * - zero-action, e.g. zero-location-on-character: "sleep" in a location affects a character
 * - one-action, e.g. thing-on-location: "open door" affects a location
 * - two-action, e.g. thing-character-on-thing: "give key to goblin" affects a thing
 * - receive-{owner}-on-{target}, e.g. receive-character-on-thing: "give 5 coins to merchant" affects a thing. The character, or the
 *   container with "put", has the consequence, because a variable has no statuses. `GivenVariableId` is what it receives
 * - time-{owner}-on-{target}, e.g. time-thing-on-variable: what happens without a command, for example to a burning lamp at each
 *   turn. `moment` says when, instead of a verb: see MOMENTS
 *
 * `owner` is what has the consequence in its statuses, and `ownerColumn` refers to the status. It is the complement or,
 * for a zero-action, what gives the action to the main character, as for the possibilities.
 *
 * `BeforeStatusId` of a row says what the target is, and the status in which it must be. With `anyStatus` it only says what
 * the target is, and it is the initial status, which cannot be deleted.
 *
 * `SupplementStatusId` says in the same way what the supplement is, and its status unless there is `anySupplementStatus`. The rows for
 * the exact status of the supplement replace those for any status: see two-action-do.js.
 *
 * A variable has no statuses: `VariableId` is the target, and `operator` and `value` say how it changes. See rule-types.js.
 */
const ACTORS = ["thing", "character"];
const OWNERS = ["thing", "location", "character"];
const TARGETS = [...OWNERS, "variable"];

const ucFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const createType = (parts, definition) => {
  const names = parts.filter((part) => part != null);
  return Object.freeze({ type: names.join("-"), entityName: names.map(ucFirst).join(""), ...definition });
};

const consequenceTypes = [];
for (const complement of ACTORS) {
  for (const supplement of [null, ...ACTORS]) {
    for (const target of TARGETS) {
      consequenceTypes.push(
        createType([complement, supplement, "on", target], {
          isZeroAction: false,
          owner: complement,
          ownerColumn: "ComplementStatusId",
          complement,
          supplement,
          target,
        }),
      );
    }
  }
}
for (const owner of OWNERS) {
  for (const target of TARGETS) {
    consequenceTypes.push(
      createType(["zero", owner, "on", target], {
        isZeroAction: true,
        owner,
        ownerColumn: "StatusId",
        complement: null,
        supplement: null,
        target,
      }),
    );
  }
}

for (const owner of ACTORS) {
  for (const target of TARGETS) {
    consequenceTypes.push(
      createType(["receive", owner, "on", target], {
        isZeroAction: false,
        isReceive: true,
        owner,
        ownerColumn: "StatusId",
        complement: null,
        supplement: null,
        target,
      }),
    );
  }
}

for (const owner of OWNERS) {
  for (const target of TARGETS) {
    consequenceTypes.push(
      createType(["time", owner, "on", target], {
        isZeroAction: false,
        isTimed: true,
        owner,
        ownerColumn: "StatusId",
        complement: null,
        supplement: null,
        target,
      }),
    );
  }
}

/**
 * When something happens without a command, after an action which succeeded. "turn": each time. "change": as soon as all the
 * conditions are true, which they were not before the command
 */
const MOMENTS = Object.freeze(["turn", "change"]);

/** Whether a moment is when the conditions become true: then there must be some, and not by chance */
exports.isOnConditions = (moment) => moment === "change";

/** Throws if a consequence happens in a moment which this version does not know */
exports.checkMoment = ({ moment }) => {
  if (!MOMENTS.includes(moment)) throw new Error(`"${moment}" is not a moment which this version of Aftertaste knows`);
};

exports.MOMENTS = MOMENTS;
/** The verbs with which something is received, by owner */
exports.RECEIVE_VERBS = Object.freeze({ thing: "put", character: "give" });
exports.consequenceTypes = Object.freeze(consequenceTypes);
