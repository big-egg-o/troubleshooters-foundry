/**
 * Data model of a gear kit (p. 109–113): its Story Point cost, whether it fills one of the five slots,
 * whether it is a Signature Gadget (p. 113), its Damage dice (0 if it is no weapon), the Combat Skill of the
 * weapon (blank for either), its tags as text, the weapon tags with an automated effect (rules/weapon-tags.mjs)
 * and the player's notes. Only Cast Characters carry gear kits.
 * @module data/gear-kit
 */

import { POOL_MAX_DICE } from "../rules/dice-pools.mjs";
import { COMBAT_SKILL_IDS } from "../rules/lists.mjs";
import { WEAPON_TAG_IDS } from "../rules/weapon-tags.mjs";

const { BooleanField, NumberField, SetField, StringField } = foundry.data.fields;

export default class GearKitData extends foundry.abstract.TypeDataModel {
  /** @override */
  static defineSchema() {
    return {
      storyPoints: new NumberField({ required: true, integer: true, min: 0, initial: 1 }),
      slotted: new BooleanField({ initial: true }),
      signature: new BooleanField(),
      damage: new NumberField({ required: true, integer: true, min: 0, max: POOL_MAX_DICE, initial: 0 }),
      weaponSkill: new StringField({ required: true, blank: true, choices: COMBAT_SKILL_IDS }),
      tags: new StringField({ required: true, blank: true }),
      weaponTags: new SetField(new StringField({ choices: WEAPON_TAG_IDS })),
      notes: new StringField({ required: true, blank: true })
    };
  }
}
