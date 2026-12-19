/**
 * Challenge outcomes (p. 84). Opposed challenges and duels count won checks the same way.
 * @module rules/challenge
 */

/**
 * Outcome IDs by number of task checks, indexed by how many succeeded (p. 84).
 * @type {Readonly<Record<number, readonly string[]>>}
 */
const OUTCOMES = Object.freeze({
  3: Object.freeze(["abysmal", "limited", "good", "great"]),
  4: Object.freeze(["abysmal", "bad", "limited", "good", "great"]),
  5: Object.freeze(["abysmal", "bad", "limited", "limited", "good", "great"])
});

/** Number of task checks a challenge can have. */
export const CHALLENGE_CHECKS = Object.freeze([3, 4, 5]);

/**
 * The outcome of a challenge.
 * @param {number} checks     Task checks in the challenge, 3–5.
 * @param {number} successes  How many of them succeeded or were won.
 * @returns {string|null}     great, good, limited, bad or abysmal; null outside the table.
 */
export function challengeOutcome(checks, successes) {
  return OUTCOMES[checks]?.[successes] ?? null;
}
