/**
 * Data model of the Cast Character, a character played by a player (glossary p. 23; D-004).
 * @module data/cast
 */

import { POOL_MAX_DICE } from "../rules/dice-pools.mjs";
import { PLOT_HOOK_IDS, SKILL_IDS, SKILL_MAX, SKILL_MIN, STORY_POINT_MAX, STORY_POINT_START } from "../rules/lists.mjs";

const { BooleanField, NumberField, SchemaField, StringField } = foundry.data.fields;

/**
 * @param {number} initial
 * @param {number} [max]
 */
const count = (initial, max) => new NumberField({ required: true, integer: true, min: 0, max, initial });

export default class CastData extends foundry.abstract.TypeDataModel {
  /** @override */
  static defineSchema() {
    const skill = () => new SchemaField({
      value: new NumberField({ required: true, integer: true, min: 0, max: SKILL_MAX, initial: SKILL_MIN }),
      tick: new BooleanField()
    });
    const plotHook = () => new StringField({ required: true, blank: true, choices: PLOT_HOOK_IDS });
    const text = () => new StringField({ required: true, blank: true });
    return {
      skills: new SchemaField(Object.fromEntries(SKILL_IDS.map(id => [id, skill()]))),
      vitality: new SchemaField({ value: count(5), max: count(5) }),
      protection: count(0, POOL_MAX_DICE),
      storyPoints: count(STORY_POINT_START, STORY_POINT_MAX),
      plotHooks: new SchemaField({ first: plotHook(), second: plotHook() }),
      languages: text(),
      abilities: text(),
      complications: text(),
      gearKits: text(),
      notes: text()
    };
  }

  /**
   * Links new Cast Characters to their tokens, so damage on the token shows on the sheet.
   * Imported or duplicated actors keep the link setting they come with.
   * @override
   */
  async _preCreate(data, options, user) {
    if ( (await super._preCreate(data, options, user)) === false ) return false;
    if ( data.prototypeToken?.actorLink === undefined ) this.parent.updateSource({ "prototypeToken.actorLink": true });
  }
}
