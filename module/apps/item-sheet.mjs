/**
 * Sheet of every item type: gear kits, Abilities and Complications. Every field saves on change.
 * @module apps/item-sheet
 */

import { POOL_MAX_DICE } from "../rules/dice-pools.mjs";
import { SKILL_IDS } from "../rules/lists.mjs";
import { WEAPON_TAG_IDS } from "../rules/weapon-tags.mjs";

/**
 * The weapon tags with an automated effect, as choices for gear kits and Director Characters' attacks.
 * @returns {{value: string, label: string}[]}
 */
export function weaponTagOptions() {
  return WEAPON_TAG_IDS.map(id => ({ value: id, label: game.i18n.localize(`TROUBLESHOOTERS.WeaponTag.${id}`) }));
}

const { HandlebarsApplicationMixin } = foundry.applications.api;

/** Template of each item type. */
const TEMPLATES = {
  gearKit: "systems/troubleshooters/templates/gear-kit-sheet.hbs",
  ability: "systems/troubleshooters/templates/ability-sheet.hbs",
  complication: "systems/troubleshooters/templates/complication-sheet.hbs"
};

export default class ItemSheet extends HandlebarsApplicationMixin(foundry.applications.sheets.ItemSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["troubleshooters", "item-sheet"],
    position: { width: 420 },
    form: { submitOnChange: true }
  };

  /** @override */
  static PARTS = {
    sheet: { template: TEMPLATES.gearKit }
  };

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    parts.sheet.template = TEMPLATES[this.document.type];
    return parts;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const skillOptions = SKILL_IDS.map(id => ({ value: id, label: game.i18n.localize(`TROUBLESHOOTERS.Skill.${id}`) }));
    skillOptions.sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
    return Object.assign(context, { system: this.document.system, fields: this.document.system.schema.fields,
      poolMax: POOL_MAX_DICE, skillOptions, weaponTagOptions: weaponTagOptions() });
  }
}
