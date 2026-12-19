/**
 * Data model of a gear kit (p. 109–113): its Story Point cost, whether it fills one of the five slots,
 * its Damage dice (0 if it is no weapon) and its tags as text. Only Cast Characters carry gear kits.
 * @module data/gear-kit
 */

import { POOL_MAX_DICE } from "../rules/dice-pools.mjs";

const { BooleanField, NumberField, StringField } = foundry.data.fields;

export default class GearKitData extends foundry.abstract.TypeDataModel {
  /** @override */
  static defineSchema() {
    return {
      storyPoints: new NumberField({ required: true, integer: true, min: 0, initial: 1 }),
      slotted: new BooleanField({ initial: true }),
      damage: new NumberField({ required: true, integer: true, min: 0, max: POOL_MAX_DICE, initial: 0 }),
      tags: new StringField({ required: true, blank: true })
    };
  }

  /**
   * Director Characters keep their weapons in their attack list.
   * @override
   */
  async _preCreate(data, options, user) {
    if ( (await super._preCreate(data, options, user)) === false ) return false;
    if ( this.parent.actor && (this.parent.actor.type !== "cast") ) {
      ui.notifications.warn("TROUBLESHOOTERS.GearKit.CastOnly", { localize: true });
      return false;
    }
  }
}
