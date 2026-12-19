/**
 * Sheet of a gear kit. Every field saves on change.
 * @module apps/gear-kit-sheet
 */

import { POOL_MAX_DICE } from "../rules/dice-pools.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;

export default class GearKitSheet extends HandlebarsApplicationMixin(foundry.applications.sheets.ItemSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["troubleshooters", "gear-kit-sheet"],
    position: { width: 420 },
    form: { submitOnChange: true }
  };

  /** @override */
  static PARTS = {
    sheet: { template: "systems/troubleshooters/templates/gear-kit-sheet.hbs" }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    return Object.assign(context, { system: this.document.system, poolMax: POOL_MAX_DICE });
  }
}
