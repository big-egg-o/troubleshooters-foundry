/**
 * Data model of the Director Character, any character the Director controls (glossary p. 23; D-004).
 * Its stat block follows the threat files chapter (p. 205–206).
 * @module data/director-character
 */

import { POOL_MAX_DICE, diceFromText } from "../rules/dice-pools.mjs";
import { DIRECTOR_KIND_IDS, SKILL_MAX } from "../rules/lists.mjs";
import { WEAPON_TAG_IDS } from "../rules/weapon-tags.mjs";

const { ArrayField, NumberField, SchemaField, SetField, StringField } = foundry.data.fields;

/**
 * @param {number|null} initial
 * @param {object} [options]
 */
const count = (initial, options) => new NumberField({ required: true, integer: true, min: 0, initial, ...options });
const skillValue = (initial, options) => count(initial, { max: SKILL_MAX, ...options });
const text = () => new StringField({ required: true, blank: true });

export default class DirectorCharacterData extends foundry.abstract.TypeDataModel {
  /** @override */
  static defineSchema() {
    return {
      kind: new StringField({ required: true, blank: true, choices: DIRECTOR_KIND_IDS }),
      basic: skillValue(35),
      specialist: skillValue(65),
      defence: skillValue(null, { nullable: true }),
      initiative: count(null, { nullable: true }),
      vitality: new SchemaField({ value: count(4), max: count(4) }),
      // Free Flips left in this fight scene, from the Flips (X) tag (p. 206).
      flips: new SchemaField({ value: count(0), max: count(0) }),
      protection: count(0, { max: POOL_MAX_DICE }),
      skills: new ArrayField(new SchemaField({ name: text(), value: skillValue(65) })),
      attacks: new ArrayField(new SchemaField({
        name: text(), value: skillValue(65), tags: text(), weaponTags: new SetField(new StringField({ choices: WEAPON_TAG_IDS })),
        damage: count(3, { nullable: true, min: 1, max: POOL_MAX_DICE })
      })),
      tags: text(),
      notes: text()
    };
  }

  /**
   * Attack damage was free text before v0.2.0 (such as "4dX"). Reads the dice count from it.
   * @override
   */
  static migrateData(source) {
    for ( const attack of source.attacks ?? [] ) {
      if ( typeof attack.damage === "string" ) attack.damage = diceFromText(attack.damage);
    }
    return super.migrateData(source);
  }

  /**
   * Numbers the tokens of new Director Characters, so chat cards tell enemies with the same name apart.
   * @override
   */
  async _preCreate(data, options, user) {
    if ( (await super._preCreate(data, options, user)) === false ) return false;
    if ( data.prototypeToken?.appendNumber === undefined ) this.parent.updateSource({ "prototypeToken.appendNumber": true });
  }
}
