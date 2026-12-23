/**
 * Sheet of every item type: gear kits, Abilities and Complications. Every field saves on change.
 * @module apps/item-sheet
 */

import { systemSheet } from "./document-sheet.mjs";
import { POOL_MAX_DICE } from "../rules/dice-pools.mjs";
import { skillOptions, weaponTagOptions } from "./options.mjs";

/** Template of each item type. */
const TEMPLATES = {
  gearKit: "systems/troubleshooters/templates/gear-kit-sheet.hbs",
  ability: "systems/troubleshooters/templates/ability-sheet.hbs",
  complication: "systems/troubleshooters/templates/complication-sheet.hbs"
};

export default class ItemSheet extends systemSheet(foundry.applications.sheets.ItemSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["item-sheet"],
    position: { width: 420 }
  };

  /** @override */
  static PARTS = {
    sheet: { template: TEMPLATES.gearKit, scrollable: [""] }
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
    const { type, system } = this.document;
    if ( type === "ability" ) context.skillOptions = skillOptions();
    if ( type === "gearKit" ) context.weaponTagOptions = weaponTagOptions();
    return Object.assign(context, { system, fields: system.schema.fields, poolMax: POOL_MAX_DICE });
  }

  /** Foundry creates the native select inside the multi-select after rendering. @override */
  _onRender(context, options) {
    super._onRender(context, options);
    const select = this.element.querySelector("multi-select select");
    if ( select ) select.setAttribute("aria-label", game.i18n.localize("TROUBLESHOOTERS.Ability.LearningSkills"));
  }
}
