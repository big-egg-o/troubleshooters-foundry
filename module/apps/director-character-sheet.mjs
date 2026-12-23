/**
 * Sheet of the Director Character. Every field saves on change.
 * @module apps/director-character-sheet
 */

import CharacterSheet from "./actor-sheet.mjs";
import { rollPool } from "../dice/dice-pools.mjs";
import { weaponTagOptions, weaponTagText } from "./options.mjs";
import { attackOnTarget } from "../dice/attack.mjs";
import { CHECK_KINDS } from "../rules/conditions.mjs";
import { rollTaskCheck } from "../dice/task-check.mjs";
import { DIRECTOR_KIND_IDS } from "../rules/lists.mjs";

/** Fixed scores that can be rolled, in sheet order. */
const SCORES = ["basic", "specialist", "defence"];

export default class DirectorCharacterSheet extends CharacterSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["director-character-sheet"],
    position: { width: 620, height: 620 },
    actions: {
      rollScore: DirectorCharacterSheet.#onRollScore,
      rollRow: DirectorCharacterSheet.#onRollRow,
      rollDamage: DirectorCharacterSheet.#onRollDamage,
      addRow: DirectorCharacterSheet.#onAddRow,
      deleteRow: DirectorCharacterSheet.#onDeleteRow
    }
  };

  /** @override */
  static PARTS = this.sheetParts("director-character-sheet");

  /** @override */
  static TABS = {
    sheet: {
      initial: "scores",
      tabs: [
        { id: "scores", label: "TROUBLESHOOTERS.Sheet.Scores", icon: "fa-solid fa-dice-d10" },
        { id: "notes", label: "TROUBLESHOOTERS.Sheet.Notes", icon: "fa-solid fa-book-open" }
      ]
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { system } = context;
    const kinds = Object.fromEntries(DIRECTOR_KIND_IDS.map(id => [id, `TROUBLESHOOTERS.Director.Kind.${id}`]));
    const scores = SCORES.map(id => ({
      id, value: system[id], canRoll: Number.isInteger(system[id]),
      label: game.i18n.localize(`TROUBLESHOOTERS.Director.${id}`)
    }));
    return Object.assign(context, {
      kinds, scores, attackFields: system.schema.fields.attacks.element.fields, weaponTagOptions: weaponTagOptions()
    });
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
   * Adds an empty row, after saving an edit that may still be on its way to the server.
   * @this {DirectorCharacterSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #onAddRow(_event, target) {
    const list = target.dataset.list;
    await this.submit();
    return this.document.update({ [`system.${list}`]: [...this.document.system[list], {}] });
  }

  /**
   * @this {DirectorCharacterSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #onDeleteRow(_event, target) {
    const { list, index } = target.dataset;
    await this.submit();
    const row = this.document.system[list][index];
    if ( !row ) return;
    const title = list === "skills" ? "TROUBLESHOOTERS.Director.DeleteSkill" : "TROUBLESHOOTERS.Director.DeleteAttack";
    const prompt = row.name ? game.i18n.format("TROUBLESHOOTERS.Director.DeleteRow", { name: row.name })
      : game.i18n.localize("TROUBLESHOOTERS.Director.DeleteUnnamed");
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title }, content: `<p>${foundry.utils.escapeHTML(prompt)}</p>`
    });
    if ( !ok ) return;
    // A concurrent edit can move a different row into this index while the dialog is open.
    if ( !foundry.utils.equals(this.document.system[list][index], row) ) {
      return ui.notifications.warn("TROUBLESHOOTERS.Director.RowChanged", { localize: true });
    }
    const rows = this.document.system[list].filter((_row, i) => i !== Number(index));
    return this.document.update({ [`system.${list}`]: rows });
  }

  /**
   * @this {DirectorCharacterSheet}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onRollDamage(_event, target) {
    const attack = this.document.system.attacks[Number(target.dataset.index)];
    return rollPool(this.document, "damage", attack.damage, undefined, { tags: weaponTagText(attack.weaponTags, attack.tags) });
  }
}
