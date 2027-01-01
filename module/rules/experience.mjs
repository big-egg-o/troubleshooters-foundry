/**
 * Experience in the post-session phase (p. 126–129; basic experience only, D-003).
 * @module rules/experience
 */

/** Where a tick comes from, in the order of the post-session phase: a used Skill, a free improvement tick, a reward. */
export const EXPERIENCE_SOURCES = Object.freeze(["tick", "free", "reward"]);

/**
 * Skill value after an Experience check: a d% roll equal to or over the Skill raises it by a d6 (p. 127).
 * There is no Karma and no Flip. Only a roll of 100 can raise a Skill of 100, so 106 is the highest value.
 * @param {number} skill
 * @param {number} roll  d% outcome, 1–100
 * @param {number} d6    The increase roll, used only if the Skill rises.
 * @returns {number}
 */
export function skillAfterExperience(skill, roll, d6) {
  return roll >= skill ? skill + d6 : skill;
}

/**
 * Skills and Abilities that already got their tick from this source. Each gets one free improvement tick, and an
 * Ability one experience tick (p. 127–128). Rewards have no limit (p. 129).
 * @param {string} source  One of EXPERIENCE_SOURCES.
 * @param {{source: string, target?: string}[]} results  Ticks used so far in this post-session phase.
 * @returns {Set<string>}
 */
export function usedTargets(source, results) {
  if ( source === "reward" ) return new Set();
  return new Set(results.filter(result => result.source === source).map(result => result.target));
}
