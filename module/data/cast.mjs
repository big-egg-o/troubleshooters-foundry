/**
 * Data model of the Cast Character, a character played by a player (glossary p. 23; D-004).
 * @module data/cast
 */

import { conditionCount } from "../conditions.mjs";
import { POOL_MAX_DICE } from "../rules/dice-pools.mjs";
import { PLOT_HOOK_IDS, SKILL_IDS, SKILL_MAX, SKILL_MIN, STORY_POINT_MAX, STORY_POINT_START } from "../rules/lists.mjs";
import { maxVitality, vitalityAfterMaxChange } from "../rules/vitality.mjs";

const { BooleanField, NumberField, SchemaField, StringField } = foundry.data.fields;

/**
 * @param {number} initial
 * @param {number} [max]
 */
const count = (initial, max) => new NumberField({ required: true, integer: true, min: 0, max, initial });

/** Linked, so damage on the token shows on the sheet, and set up for players to see with and to recognise. */
const TOKEN_DEFAULTS = {
  actorLink: true, sight: { enabled: true }, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY,
  displayName: CONST.TOKEN_DISPLAY_MODES.HOVER, displayBars: CONST.TOKEN_DISPLAY_MODES.HOVER
};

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
      // Max Vitality is worked out, not stored.
      vitality: new SchemaField({ value: count(4) }),
      protection: count(0, POOL_MAX_DICE),
      storyPoints: count(STORY_POINT_START, STORY_POINT_MAX),
      plotHooks: new SchemaField({ first: plotHook(), second: plotHook() }),
      languages: text(),
      notes: text()
    };
  }

  /**
   * Token defaults of new Cast Characters. Imported or duplicated actors keep the settings they come with.
   * @override
   */
  async _preCreate(data, options, user) {
    if ( (await super._preCreate(data, options, user)) === false ) return false;
    const prototypeToken = foundry.utils.mergeObject(TOKEN_DEFAULTS, data.prototypeToken ?? {}, { inplace: false });
    this.parent.updateSource({ prototypeToken });
  }

  /** @override */
  prepareDerivedData() {
    const max = this.#maxVitality();
    this.vitality.max = max;
    this.vitality.value = Math.min(this.vitality.value, max);
  }

  /**
   * Current Vitality follows a Max Vitality changed by the Skills (D-015).
   * @override
   */
  async _preUpdate(changes, options, user) {
    if ( (await super._preUpdate(changes, options, user)) === false ) return false;
    const { skills, vitality } = changes.system ?? {};
    const max = this.#maxVitality(skills);
    if ( max === this.vitality.max ) return;
    const value = vitalityAfterMaxChange(vitality?.value ?? this.vitality.value, this.vitality.max, max);
    foundry.utils.setProperty(changes, "system.vitality.value", value);
  }

  /**
   * @param {object} [changes]  Changed Skills.
   * @returns {number}
   */
  #maxVitality(changes) {
    const [agility, melee, rangedCombat] = ["agility", "melee", "rangedCombat"]
      .map(id => changes?.[id]?.value ?? this.skills[id].value);
    return maxVitality(agility, melee, rangedCombat, conditionCount(this.parent, "exhausted"));
  }
}
