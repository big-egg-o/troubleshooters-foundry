/**
 * The book's Conditions as Foundry token status effects (p. 100–101), replacing the core list.
 * Foundry's Dead marker is kept for the combat tracker's defeated state.
 * @module conditions
 */

import { CONDITION_IDS, EXHAUSTED_IDS } from "./rules/lists.mjs";

const ICONS = {
  blinded: "blind", deaf: "deaf", exhausted: "sleep", exhausted2: "sleep", frightened: "terror", intoxicated: "tankard",
  mortalPeril: "bones", onFire: "fire", outCold: "unconscious", overburdened: "item-bag", paralysed: "paralysis",
  prone: "falling", restrained: "net", stunned: "daze", surprised: "lightning", terrified: "hazard", wounded: "blood"
};

/** Replaces CONFIG.statusEffects with the Conditions. Call during init. */
export function configureConditions() {
  const dead = CONFIG.statusEffects.dead;
  CONFIG.statusEffects.length = 0;
  for ( const id of CONDITION_IDS ) {
    CONFIG.statusEffects[id] = { id, name: `TROUBLESHOOTERS.Condition.${id}`, img: `icons/svg/${ICONS[id]}.svg` };
  }
  CONFIG.statusEffects.dead = dead;
  CONFIG.specialStatusEffects.BLIND = "blinded";
}

/**
 * Exhausted is dropped after a good night's sleep (p. 100), so outside a fight Vitality is then full again.
 * @param {ActiveEffect} effect
 * @param {object} _options
 * @param {string} userId
 */
export function onDeleteActiveEffect(effect, _options, userId) {
  const actor = effect.parent;
  if ( (userId !== game.user.id) || (actor?.type !== "cast") || actor.inCombat ) return;
  if ( EXHAUSTED_IDS.some(id => effect.statuses.has(id)) ) actor.update({ "system.vitality.value": actor.system.vitality.max });
}
