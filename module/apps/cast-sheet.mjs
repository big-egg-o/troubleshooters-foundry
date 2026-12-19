/**
 * Sheet of the Cast Character. Every field saves on change.
 * @module apps/cast-sheet
 */

import { rollPool } from "../dice/dice-pools.mjs";
import { attackOnTarget } from "../dice/attack.mjs";
import { CHECK_KINDS } from "../rules/conditions.mjs";
import { rollTaskCheck } from "../dice/task-check.mjs";
import { rollExperienceCheck } from "../dice/experience.mjs";
import { maxVitality, vitalityAfterMaxChange } from "../rules/vitality.mjs";
import { changeStoryPoints } from "../rules/story-points.mjs";
import { changeStoryPointsFor } from "../story-points.mjs";
import { POOL_KINDS, POOL_MAX_DICE } from "../rules/dice-pools.mjs";
import { COMBAT_SKILL_IDS, GEAR_KIT_SLOTS, PLOT_HOOK_IDS, SKILL_IDS, SKILL_MAX, STORY_POINT_MAX } from "../rules/lists.mjs";

/** Free-text fields shown as text areas, in sheet order. */
const TEXT_FIELDS = ["languages", "notes"];

const { HandlebarsApplicationMixin } = foundry.applications.api;

export default class CastSheet extends HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["troubleshooters", "cast-sheet"],
    position: { width: 680, height: 760 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      rollSkill: CastSheet.#onRollSkill, rollPool: CastSheet.#onRollPool,
      stepStoryPoints: CastSheet.#onStepStoryPoints, storyPointReason: CastSheet.#onStoryPointReason,
      rollExperience: CastSheet.#onRollExperience, workOutMaxVitality: CastSheet.#onWorkOutMaxVitality,
      addItem: CastSheet.#onAddItem, editItem: CastSheet.#onEditItem, deleteItem: CastSheet.#onDeleteItem,
      slotGearKit: CastSheet.#onSlotGearKit, rollGearKitDamage: CastSheet.#onRollGearKitDamage
    }
  };

  /** @override */
  static PARTS = {
    sheet: { template: "systems/troubleshooters/templates/cast-sheet.hbs", scrollable: [""] }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    const skills = SKILL_IDS.map(id => ({
      id, label: game.i18n.localize(`TROUBLESHOOTERS.Skill.${id}`), ...system.skills[id]
    }));
    skills.sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
    const plotHooks = Object.fromEntries(PLOT_HOOK_IDS.map(id => [id, `TROUBLESHOOTERS.PlotHook.${id}`]));
    const limits = { skill: SKILL_MAX, storyPoints: STORY_POINT_MAX };
    const { gearKit: gearKits, ability: abilities, complication: complications } = this.document.itemTypes;
    for ( const items of [gearKits, abilities, complications] ) items.sort((a, b) => a.sort - b.sort);
    const slots = { used: gearKits.filter(kit => kit.system.slotted).length, max: GEAR_KIT_SLOTS };
    slots.over = slots.used > slots.max;
    return Object.assign(context, { system, skills, plotHooks, limits, textFields: TEXT_FIELDS, poolKinds: POOL_KINDS, poolMax: POOL_MAX_DICE,
      outCold: this.document.statuses.has("outCold"), gearKits, slots, abilities, complications });
  }

  /**
   * A clamped value can equal the stored one, so nothing changes and the sheet would keep showing
   * what was typed. Redraw in that case.
   * @override
   */
  async _processSubmitData(event, form, submitData, options) {
    const result = await super._processSubmitData(event, form, submitData, options);
    if ( !result?.updated ) this.render();
    return result;
  }

  /**
   * @this {CastSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onRollSkill(_event, target) {
    const id = target.dataset.skill;
    const label = game.i18n.localize(`TROUBLESHOOTERS.Skill.${id}`);
    const isAttack = COMBAT_SKILL_IDS.includes(id);
    return rollTaskCheck(this.document, { label, skill: this.document.system.skills[id].value, skillId: id,
      kind: isAttack ? CHECK_KINDS.ATTACK : CHECK_KINDS.OTHER, attack: isAttack ? attackOnTarget(null) : null });
  }

  /**
   * @this {CastSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onRollPool(_event, target) {
    return rollPool(this.document, target.dataset.kind);
  }

  /**
   * Adds or takes away one Story Point, within 0 and the cap.
   * @this {CastSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onStepStoryPoints(_event, target) {
    const points = changeStoryPoints(this.document.system.storyPoints, Number(target.dataset.step));
    if ( points !== null ) return this.document.update({ "system.storyPoints": points });
  }

  /**
   * @this {CastSheet}
   */
  static #onStoryPointReason() {
    return changeStoryPointsFor(this.document);
  }

  /**
   * @this {CastSheet}
   */
  static #onRollExperience() {
    return rollExperienceCheck(this.document);
  }

  /**
   * Sets Max Vitality from Agility and the Combat Skills (D-008). Current Vitality follows (RQ-011).
   * @this {CastSheet}
   */
  static #onWorkOutMaxVitality() {
    const { skills, vitality } = this.document.system;
    const max = maxVitality(skills.agility.value, skills.melee.value, skills.rangedCombat.value);
    const value = vitalityAfterMaxChange(vitality.value, vitality.max, max);
    return this.document.update({ "system.vitality.max": max, "system.vitality.value": value });
  }

  /**
   * The item on the row of the clicked control.
   * @param {HTMLElement} target
   * @returns {Item|undefined}
   */
  #item(target) {
    return this.document.items.get(target.closest("[data-item-id]")?.dataset.itemId);
  }

  /**
   * Creates an item of the button's type and opens its sheet.
   * @this {CastSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #onAddItem(_event, target) {
    const { type } = target.dataset;
    const [item] = await this.document.createEmbeddedDocuments("Item", [{ type, name: game.i18n.localize(`TYPES.Item.${type}`) }]);
    return item?.sheet.render({ force: true });
  }

  /**
   * @this {CastSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onEditItem(_event, target) {
    return this.#item(target)?.sheet.render({ force: true });
  }

  /**
   * @this {CastSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onDeleteItem(_event, target) {
    return this.#item(target)?.deleteDialog();
  }

  /**
   * @this {CastSheet}
   * @param {PointerEvent} _event
   * @param {HTMLInputElement} target
   */
  static #onSlotGearKit(_event, target) {
    return this.#item(target)?.update({ "system.slotted": target.checked });
  }

  /**
   * @this {CastSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onRollGearKitDamage(_event, target) {
    const kit = this.#item(target);
    return rollPool(this.document, "damage", kit?.system.damage, undefined, { tags: kit?.system.tags });
  }
}
