/**
 * Data model of an Ability (p. 60–61): its tier, its prerequisites as text, the Skills that can put
 * ticks towards learning it, the ticks it costs, and whether the character has learned it yet.
 * What it can do to a check is ticked in uses; other effects are left to the players, who can write them in the
 * notes. Only Cast Characters have Abilities.
 * @module data/ability
 */

import { useAbility } from "../abilities.mjs";
import { SKILL_IDS } from "../rules/lists.mjs";
import { ABILITY_USES } from "../rules/story-points.mjs";

const { BooleanField, NumberField, SetField, StringField } = foundry.data.fields;

/**
 * @param {number} initial
 */
const count = initial => new NumberField({ required: true, integer: true, min: 0, initial });

export default class AbilityData extends foundry.abstract.TypeDataModel {
  /** @override */
  static defineSchema() {
    return {
      tier: count(0),
      prerequisites: new StringField({ required: true, blank: true }),
      learningSkills: new SetField(new StringField({ choices: SKILL_IDS })),
      uses: new SetField(new StringField({ choices: Object.keys(ABILITY_USES) })),
      cost: count(5),
      learned: new BooleanField({ initial: true }),
      ticks: count(0),
      notes: new StringField({ required: true, blank: true })
    };
  }

  /** Called by the macros that onHotbarDrop in abilities.mjs makes. */
  use() {
    return useAbility(this.parent);
  }
}
