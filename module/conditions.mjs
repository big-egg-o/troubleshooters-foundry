/**
 * The book's Conditions as Foundry token status effects (p. 100–101), replacing the core list.
 * Foundry's Dead marker is kept for the combat tracker's defeated state.
 * @module conditions
 */

import { CONDITION_IDS } from "./rules/lists.mjs";

const ICONS = {
  blinded: "blind", deaf: "deaf", exhausted: "sleep", frightened: "terror", intoxicated: "tankard",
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
