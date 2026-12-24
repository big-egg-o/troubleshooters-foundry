/**
 * Data model of an Ability (p. 60–61): its tier, its prerequisites as text, the Skills that can put
 * ticks towards learning it, the ticks it costs, and whether the character has learned it yet.
 * Effects are left to the players, who can write them in the notes. Only Cast Characters have Abilities.
 * @module data/ability
 */

import { SKILL_IDS } from "../rules/lists.mjs";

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
      cost: count(5),
      learned: new BooleanField({ initial: true }),
      ticks: count(0),
      notes: new StringField({ required: true, blank: true })
    };
  }
}
