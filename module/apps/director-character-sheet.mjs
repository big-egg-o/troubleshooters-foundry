/**
 * Sheet of the Director Character. Every field saves on change.
 * @module apps/director-character-sheet
 */

import { rollPool } from "../dice/dice-pools.mjs";
import { weaponTagOptions } from "./item-sheet.mjs";
import { attackOnTarget } from "../dice/attack.mjs";
import { CHECK_KINDS } from "../rules/conditions.mjs";
import { rollTaskCheck } from "../dice/task-check.mjs";
import { POOL_KINDS, POOL_MAX_DICE } from "../rules/dice-pools.mjs";
import { DIRECTOR_KIND_IDS, SKILL_MAX } from "../rules/lists.mjs";

/** Fixed scores that can be rolled, in sheet order. */
const SCORES = ["basic", "specialist", "defence"];

const { HandlebarsApplicationMixin } = foundry.applications.api;

export default class DirectorCharacterSheet extends HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["troubleshooters", "director-character-sheet"],
    position: { width: 620, height: 700 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      rollScore: DirectorCharacterSheet.#onRollScore,
      rollRow: DirectorCharacterSheet.#onRollRow,
      rollPool: DirectorCharacterSheet.#onRollPool,
      rollDamage: DirectorCharacterSheet.#onRollDamage,
      addRow: DirectorCharacterSheet.#onAddRow,
      deleteRow: DirectorCharacterSheet.#onDeleteRow
    }
  };

  /** @override */
  static PARTS = {
    sheet: { template: "systems/troubleshooters/templates/director-character-sheet.hbs", scrollable: [""] }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    const kinds = Object.fromEntries(DIRECTOR_KIND_IDS.map(id => [id, `TROUBLESHOOTERS.Director.Kind.${id}`]));
    const scores = SCORES.map(id => ({
      id, value: system[id], canRoll: Number.isInteger(system[id]),
      label: game.i18n.localize(`TROUBLESHOOTERS.Director.${id}`)
    }));
    return Object.assign(context, { system, kinds, scores, skillMax: SKILL_MAX, poolKinds: POOL_KINDS, poolMax: POOL_MAX_DICE,
      attackFields: this.document.system.schema.fields.attacks.element.fields, weaponTagOptions: weaponTagOptions(),
      outCold: this.document.statuses.has("outCold") });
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
   * @this {DirectorCharacterSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onRollScore(_event, target) {
    const id = target.dataset.score;
    const label = game.i18n.localize(`TROUBLESHOOTERS.Director.${id}`);
    const kind = id === "defence" ? CHECK_KINDS.DEFENCE : CHECK_KINDS.OTHER;
    return rollTaskCheck(this.document, { label, skill: this.document.system[id], kind });
  }

  /**
   * Rolls a row of the Skills or Attacks list.
   * @this {DirectorCharacterSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onRollRow(_event, target) {
    const { list, index } = target.dataset;
    const row = this.document.system[list][Number(index)];
    const isAttack = list === "attacks";
    return rollTaskCheck(this.document, { label: row.name, skill: row.value,
      kind: isAttack ? CHECK_KINDS.ATTACK : CHECK_KINDS.OTHER, attack: isAttack ? attackOnTarget(row.damage) : null,
      weapon: isAttack ? { tags: row.tags, tagIds: [...row.weaponTags] } : null });
  }

  /**
   * @this {DirectorCharacterSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onAddRow(_event, target) {
    const list = target.dataset.list;
    return this.document.update({ [`system.${list}`]: [...this.document.system[list], {}] });
  }

  /**
   * @this {DirectorCharacterSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onDeleteRow(_event, target) {
    const { list, index } = target.dataset;
    const rows = this.document.system[list].filter((_row, i) => i !== Number(index));
    return this.document.update({ [`system.${list}`]: rows });
  }

  /**
   * @this {DirectorCharacterSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onRollPool(_event, target) {
    return rollPool(this.document, target.dataset.kind);
  }

  /**
   * @this {DirectorCharacterSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onRollDamage(_event, target) {
    const attack = this.document.system.attacks[Number(target.dataset.index)];
    return rollPool(this.document, "damage", attack.damage);
  }
}
