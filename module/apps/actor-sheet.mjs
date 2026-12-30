/** Shared controls for Cast and Director Characters. */
import { systemSheet } from "./document-sheet.mjs";
import { rollPool } from "../dice/dice-pools.mjs";
import { POOL_KINDS, POOL_MAX_DICE } from "../rules/dice-pools.mjs";
import { CONDITION_IDS, SKILL_MAX, STACKING_CONDITION_IDS, STORY_POINT_MAX } from "../rules/lists.mjs";

export default class CharacterSheet extends systemSheet(foundry.applications.sheets.ActorSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["tt-character"],
    actions: {
      rollPool(_event, target) {
        return rollPool(this.document, target.dataset.kind);
      },
      dropCondition(_event, target) {
        return this.document.toggleStatusEffect(target.dataset.condition, { active: false });
      },
      // Foundry shows nothing at all to users who may not browse files.
      editImage(event, target) {
        if ( !game.user.can("FILES_BROWSE") ) {
          return ui.notifications.warn("TROUBLESHOOTERS.Sheet.NoFileBrowser", { localize: true });
        }
        return foundry.applications.api.DocumentSheetV2.DEFAULT_OPTIONS.actions.editImage.call(this, event, target);
      }
    }
  };

  /** @param {string} template */
  static sheetParts(template) {
    return {
      sheet: {
        template: `systems/troubleshooters/templates/${template}.hbs`,
        templates: ["systems/troubleshooters/templates/actor-header.hbs"],
        scrollable: [""]
      }
    };
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { system, statuses, type } = this.document;
    const isCast = type === "cast";
    // The stacking Conditions of a Cast Character have counters instead.
    const activeConditions = CONDITION_IDS.filter(id => statuses.has(id) && !(isCast && STACKING_CONDITION_IDS.includes(id)))
      .map(id => ({ id, label: game.i18n.localize(`TROUBLESHOOTERS.Condition.${id}`) }));
    return Object.assign(context, {
      system, isCast, activeConditions, outCold: statuses.has("outCold"),
      skillMax: SKILL_MAX, storyPointMax: STORY_POINT_MAX, poolKinds: POOL_KINDS, poolMax: POOL_MAX_DICE
    });
  }

  /** Observers still need to navigate the sheet. @override */
  _toggleDisabled(disabled) {
    super._toggleDisabled(disabled);
    for ( const tab of this.element.querySelectorAll(".tabs button") ) tab.disabled = false;
  }

  /** Show the selected page even in a window too short to fit the header. @override */
  changeTab(tab, group, options) {
    super.changeTab(tab, group, options);
    const sheet = this.element.querySelector(".tt-sheet");
    const header = sheet.querySelector(".tt-header");
    sheet.scrollTop = header.offsetHeight > sheet.clientHeight / 2 ? header.offsetHeight : 0;
  }
}
