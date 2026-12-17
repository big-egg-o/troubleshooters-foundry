/**
 * Vitality loss, Recovery and the Conditions that may be taken instead of Vitality loss (p. 94–95).
 * @module rules/vitality
 */

/** How a hit can be taken (p. 95). */
export const DAMAGE_CHOICES = Object.freeze({ LOSS: "loss", WOUNDED: "wounded", MORTAL_PERIL: "mortalPeril" });

/**
 * Vitality after a hit: each Soak point cancels one point of damage, and Vitality stops at 0 (Out Cold).
 * @param {number} current
 * @param {number} damage   Points from the Damage roll.
 * @param {number} [soak]   Points from the Soak roll.
 * @returns {number}
 */
export function vitalityAfterDamage(current, damage, soak = 0) {
  return Math.max(current - Math.max(damage - soak, 0), 0);
}

/**
 * Vitality after a Recovery roll, never above Max Vitality.
 * @param {number} current
 * @param {number} points
 * @param {number} max
 * @returns {number}
 */
export function vitalityAfterRecovery(current, points, max) {
  return Math.max(Math.min(current + points, max), current);
}

/**
 * Ways a character may take a hit (p. 95): Cast Characters and Bosses may take Wounded or Mortal Peril,
 * Lieutenants only Wounded, everyone else only Vitality loss.
 * @param {string} actorType  "cast" or "directorCharacter".
 * @param {string} [kind]     Director Character kind.
 * @returns {string[]}  DAMAGE_CHOICES values.
 */
export function damageChoices(actorType, kind) {
  const { LOSS, WOUNDED, MORTAL_PERIL } = DAMAGE_CHOICES;
  if ( (actorType === "cast") || (kind === "boss") ) return [LOSS, WOUNDED, MORTAL_PERIL];
  if ( kind === "lieutenant" ) return [LOSS, WOUNDED];
  return [LOSS];
}
