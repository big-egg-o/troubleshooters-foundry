/**
 * Sheet of the Cast Character. Every field saves on change.
 * @module apps/cast-sheet
 */

import { skillOptions, weaponTagText } from "./options.mjs";
import CharacterSheet from "./actor-sheet.mjs";
import { useAbility } from "../abilities.mjs";
import { rollPool } from "../dice/dice-pools.mjs";
import { attackOnTarget } from "../dice/attack.mjs";
import { CHECK_KINDS } from "../rules/conditions.mjs";
import { rollTaskCheck } from "../dice/task-check.mjs";
import ExperienceWizard from "./experience-wizard.mjs";
import { changeStoryPoints } from "../rules/story-points.mjs";
import { changeStoryPointsFor } from "../story-points.mjs";
import { conditionCount, sleepWell, stepCondition } from "../conditions.mjs";
import { COMBAT_SKILL_IDS, CONDITION_STACK_MAX, GEAR_KIT_SLOTS, PLOT_HOOK_IDS, STACKING_CONDITION_IDS } from "../rules/lists.mjs";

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
      stepCondition: CastSheet.#onStepCondition, sleepWell: CastSheet.#onSleepWell,
      openExperience: CastSheet.#onOpenExperience,
      addItem: CastSheet.#onAddItem, editItem: CastSheet.#onEditItem, deleteItem: CastSheet.#onDeleteItem,
      useAbility: CastSheet.#onUseAbility, slotGearKit: CastSheet.#onSlotGearKit, rollGearKitDamage: CastSheet.#onRollGearKitDamage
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
    const conditions = STACKING_CONDITION_IDS.map(id => {
      const count = conditionCount(this.document, id);
      return { id, count, label: game.i18n.localize(`TROUBLESHOOTERS.Condition.${id}`), full: count === CONDITION_STACK_MAX };
    });
    return Object.assign(context, {
      conditions,
      skills, ticks, plotHooks, textFields: TEXT_FIELDS, gearKits, slots, abilities, complications
    });
  }

  /** @this {CastSheet} */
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
   */
  static #onStepStoryPoints(_event, target) {
    const points = changeStoryPoints(this.document.system.storyPoints, Number(target.dataset.step));
    if ( points !== null ) return this.document.update({ "system.storyPoints": points });
  }

  /**
   * The button stays off until the sheet is drawn again, so a double click can't add the Condition twice.
   * @this {CastSheet}
   */
  static #onStepCondition(_event, target) {
    target.disabled = true;
    return stepCondition(this.document, target.dataset.condition, Number(target.dataset.step));
  }

  /**
   * The second click of a double click doesn't count as another night.
   * @this {CastSheet}
   */
  static #onSleepWell(event) {
    if ( event.detail < 2 ) return sleepWell(this.document);
  }

  /** @this {CastSheet} */
  static #onStoryPointReason() {
    return changeStoryPointsFor(this.document);
  }

  /** @this {CastSheet} */
  static #onOpenExperience() {
    return ExperienceWizard.open(this.document);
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
   * Opens an item's sheet on the side of this window with more room, so it covers as little of it as possible.
   * @param {Item} [item]
   */
  #openItem(item) {
    if ( !item ) return;
    const { left, top, width } = this.position;
    const right = left + width;
    const position = { left: window.innerWidth - right >= left ? right : left - item.sheet.position.width, top };
    return item.sheet.render({ force: true, ...(!item.sheet.rendered && { position }) });
  }

  /**
   * Creates an item of the button's type and opens its sheet.
   * @this {CastSheet}
   */
  static async #onAddItem(_event, target) {
    const { type } = target.dataset;
    const [item] = await this.document.createEmbeddedDocuments("Item", [{ type, name: game.i18n.localize(`TYPES.Item.${type}`) }]);
    return this.#openItem(item);
  }

  /** @this {CastSheet} */
  static #onEditItem(_event, target) {
    return this.#openItem(this.#item(target));
  }

  /** @this {CastSheet} */
  static #onDeleteItem(_event, target) {
    return this.#item(target)?.deleteDialog();
  }

  /** @this {CastSheet} */
  static #onUseAbility(_event, target) {
    return useAbility(this.#item(target));
  }

  /** @this {CastSheet} */
  static #onSlotGearKit(_event, target) {
    return this.#item(target)?.update({ "system.slotted": target.checked });
  }

  /** @this {CastSheet} */
  static #onRollGearKitDamage(_event, target) {
    const kit = this.#item(target);
    if ( !kit ) return;
    const { damage, weaponTags, tags } = kit.system;
    return rollPool(this.document, "damage", damage, undefined, { tags: weaponTagText(weaponTags, tags), tagIds: [...weaponTags] });
  }
}
