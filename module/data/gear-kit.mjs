/**
 * Data model of a gear kit (p. 109–113): its Story Point cost, whether it fills one of the five slots,
 * its Damage dice (0 if it is no weapon), its tags as text and the
 * weapon tags with an automated effect (rules/weapon-tags.mjs). Only Cast Characters carry gear kits.
 * @module data/gear-kit
 */

import { POOL_MAX_DICE } from "../rules/dice-pools.mjs";
import { WEAPON_TAG_IDS } from "../rules/weapon-tags.mjs";
import { refuseUnlessCast } from "./cast-only.mjs";

const { BooleanField, NumberField, SetField, StringField } = foundry.data.fields;

export default class GearKitData extends foundry.abstract.TypeDataModel {
  /** @override */
  static defineSchema() {
    return {
      storyPoints: new NumberField({ required: true, integer: true, min: 0, initial: 1 }),
      slotted: new BooleanField({ initial: true }),
      damage: new NumberField({ required: true, integer: true, min: 0, max: POOL_MAX_DICE, initial: 0 }),
      tags: new StringField({ required: true, blank: true }),
      weaponTags: new SetField(new StringField({ choices: WEAPON_TAG_IDS }))
    };
  }

  /**
   * Director Characters keep their weapons in their attack list.
   * @override
   */
  async _preCreate(data, options, user) {
    if ( (await super._preCreate(data, options, user)) === false ) return false;
    return refuseUnlessCast(this.parent, "TROUBLESHOOTERS.GearKit.CastOnly");
  }
}
