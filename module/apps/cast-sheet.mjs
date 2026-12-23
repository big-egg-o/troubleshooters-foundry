/**
 * Sheet of the Cast Character. Every field saves on change.
 * @module apps/cast-sheet
 */

import { skillOptions, weaponTagText } from "./options.mjs";
import CharacterSheet from "./actor-sheet.mjs";
import { rollPool } from "../dice/dice-pools.mjs";
import { attackOnTarget } from "../dice/attack.mjs";
import { CHECK_KINDS } from "../rules/conditions.mjs";
import { rollTaskCheck } from "../dice/task-check.mjs";
import { rollExperienceCheck } from "../dice/experience.mjs";
import { maxVitality, vitalityAfterMaxChange } from "../rules/vitality.mjs";
import { changeStoryPoints } from "../rules/story-points.mjs";
import { changeStoryPointsFor } from "../story-points.mjs";
import { COMBAT_SKILL_IDS, GEAR_KIT_SLOTS, PLOT_HOOK_IDS } from "../rules/lists.mjs";

/** Free-text fields shown as text areas, in sheet order. */
const TEXT_FIELDS = ["languages", "notes"];

export default class CastSheet extends CharacterSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["cast-sheet"],
    position: { width: 680, height: 760 },
    actions: {
      rollSkill: CastSheet.#onRollSkill,
      stepStoryPoints: CastSheet.#onStepStoryPoints, storyPointReason: CastSheet.#onStoryPointReason,
      rollExperience: CastSheet.#onRollExperience, workOutMaxVitality: CastSheet.#onWorkOutMaxVitality,
      addItem: CastSheet.#onAddItem, editItem: CastSheet.#onEditItem, deleteItem: CastSheet.#onDeleteItem,
      slotGearKit: CastSheet.#onSlotGearKit, rollGearKitDamage: CastSheet.#onRollGearKitDamage
    }
  };

  /** @override */
  static PARTS = this.sheetParts("cast-sheet");

  /** @override */
  static TABS = {
    sheet: {
      initial: "skills",
      tabs: [
        { id: "skills", label: "TROUBLESHOOTERS.Cast.Skills", icon: "fa-solid fa-dice-d10" },
        { id: "items", label: "TROUBLESHOOTERS.Sheet.Items", icon: "fa-solid fa-suitcase" },
        { id: "notes", label: "TROUBLESHOOTERS.Sheet.Notes", icon: "fa-solid fa-book-open" }
      ]
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const skills = skillOptions().map(({ value: id, label }) => ({ id, label, ...context.system.skills[id] }));
    const ticks = skills.filter(skill => skill.tick).length;
    const plotHooks = Object.fromEntries(PLOT_HOOK_IDS.map(id => [id, `TROUBLESHOOTERS.PlotHook.${id}`]));
    const { gearKit, ability, complication } = this.document.itemTypes;
    const byOrder = (a, b) => a.sort - b.sort;
    const gearKits = gearKit.toSorted(byOrder).map(({ id, name, system }) => ({
      id, name, system, tags: weaponTagText(system.weaponTags, system.tags)
    }));
    const abilities = ability.toSorted(byOrder).map(({ id, name, system }) => ({
      id, name, system,
      learning: skills.filter(skill => system.learningSkills.has(skill.id)).map(skill => skill.label).join(", ")
    }));
    const complications = complication.toSorted(byOrder);
    const slots = { used: gearKits.filter(kit => kit.system.slotted).length, max: GEAR_KIT_SLOTS };
    slots.over = slots.used > slots.max;
    return Object.assign(context, {
      skills, ticks, plotHooks, textFields: TEXT_FIELDS, gearKits, slots, abilities, complications
    });
  }

  /**
   * @this {CastSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #onRollSkill(_event, target) {
    const id = target.dataset.skill;
    const label = game.i18n.localize(`TROUBLESHOOTERS.Skill.${id}`);
    let kind = COMBAT_SKILL_IDS.includes(id) ? CHECK_KINDS.ATTACK : CHECK_KINDS.OTHER;
    // Without a target, a Melee check can be an attack or a defence, and Conditions and Karma treat those differently.
    if ( (id === "melee") && !game.user.targets.size ) {
      kind = await foundry.applications.api.DialogV2.wait({
        window: { title: label },
        content: `<p>${game.i18n.localize("TROUBLESHOOTERS.Check.MeleeKind.Question")}</p>`,
        buttons: [CHECK_KINDS.ATTACK, CHECK_KINDS.DEFENCE].map(action => ({
          action, label: `TROUBLESHOOTERS.Check.MeleeKind.${action}`, default: action === CHECK_KINDS.ATTACK
        }))
      });
      if ( !kind ) return;
    }
    return rollTaskCheck(this.document, { label, skill: this.document.system.skills[id].value, skillId: id,
      kind, attack: kind === CHECK_KINDS.ATTACK ? attackOnTarget(null) : null });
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
    if ( !kit ) return;
    const { damage, weaponTags, tags } = kit.system;
    return rollPool(this.document, "damage", damage, undefined, { tags: weaponTagText(weaponTags, tags) });
  }
}
