/**
 * Pips that Conditions and combat Karma put on a task check (p. 95, p. 100–101).
 * Only the penalties that follow from the check itself are here; ones that depend on zones,
 * the source of a fear or the Director's judgement are left to the table.
 * @module rules/conditions
 */

/** Kinds of task check that Conditions treat differently. */
export const CHECK_KINDS = Object.freeze({ ATTACK: "attack", DEFENCE: "defence", OTHER: "other" });

/** Conditions that rule out Defence checks: Out Cold (p. 95) and Intoxicated (p. 100) by the book, Paralysed by our own ruling (D-021). */
export const NO_DEFENCE_CONDITIONS = Object.freeze(["outCold", "intoxicated", "paralysed"]);

/** Pips on the next check after an Attack check with Bad Karma (p. 95). */
const BAD_KARMA_ATTACK_PIPS = -2;

/** Skills that Blinded affects besides attacks and defences (p. 100). */
const BLINDED_SKILLS = ["search", "investigation"];

/**
 * Pips one Condition puts on a check, or 0.
 * @param {string} id        Condition ID.
 * @param {string} kind      One of CHECK_KINDS.
 * @param {string} [skillId] Skill ID of the check, if it is a Skill.
 * @param {boolean} freshWound  Whether the fight that caused Wounded is still going on.
 * @param {number} intoxicated  How many Intoxicated the character has.
 * @returns {number}
 */
function pipsFor(id, kind, skillId, freshWound, intoxicated) {
  const { ATTACK, DEFENCE } = CHECK_KINDS;
  switch ( id ) {
    case "blinded": return ((kind === ATTACK) || (kind === DEFENCE) || BLINDED_SKILLS.includes(skillId)) ? -5 : 0;
    case "frightened": return kind === ATTACK ? -2 : 0;
    case "intoxicated": return -2 * intoxicated;
    case "overburdened": return kind === ATTACK ? -2 : 0;
    // Agility only defends against ranged attacks from another zone (p. 94), which Prone doesn't make harder (p. 101).
    case "prone": return ((kind === DEFENCE) && (skillId !== "agility")) ? -2 : 0;
    case "stunned": return kind === ATTACK ? -5 : -2;
    case "terrified": return -2;
    case "wounded": return freshWound ? 0 : -2;
    default: return 0;
  }
}

/**
 * The Conditions and combat Karma that change a check, with their pips.
 * @param {object} check
 * @param {Iterable<string>} check.conditions  Condition IDs the character has.
 * @param {string} check.kind                  One of CHECK_KINDS.
 * @param {string} [check.skillId]             Skill ID of the check, if it is a Skill.
 * @param {boolean} [check.freshWound=false]   Whether the fight that caused Wounded is still going on (it counts after that).
 * @param {number} [check.intoxicated=1]       How many Intoxicated the character has, if any.
 * @param {boolean} [check.badKarma=false]     Whether the character's last attack had Bad Karma.
 * @returns {{id: string, pips: number}[]}  Condition IDs, and "badKarma" for the Karma penalty.
 */
export function checkPenalties({ conditions, kind, skillId, freshWound = false, intoxicated = 1, badKarma = false }) {
  const penalties = [...conditions].map(id => ({ id, pips: pipsFor(id, kind, skillId, freshWound, intoxicated) }))
    .filter(({ pips }) => pips);
  if ( badKarma ) penalties.push({ id: "badKarma", pips: BAD_KARMA_ATTACK_PIPS });
  return penalties;
}
