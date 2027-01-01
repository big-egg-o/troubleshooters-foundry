/**
 * The experience part of the post-session phase, one step at a time (p. 126–129): ticked Skills, free improvement
 * ticks, then rewards. What was done so far is kept on the character until the player finishes or the next Skill is
 * rolled, so closing the window doesn't allow a second free tick for the same Skill.
 * @module apps/experience-wizard
 */

import { skillOptions } from "./options.mjs";
import { paragraphs } from "../chat.mjs";
import { EXPERIENCE_SOURCES, skillAfterExperience, usedTargets } from "../rules/experience.mjs";

const { DocumentSheetV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Uses of a ticked Skill other than a check or an Ability. The player notes the tick for a language by hand. */
const OTHER_USES = ["language", "drop"];

/**
 * @typedef {object} ExperienceResult  One used tick, as kept in the character's flags.
 * @property {string} source    One of EXPERIENCE_SOURCES.
 * @property {string} type      "check", "ability" or one of OTHER_USES.
 * @property {string} [target]  Skill ID or item ID of the Ability that got the tick.
 * @property {number} [old]     Skill value before the check.
 * @property {number} [roll]    d% outcome.
 * @property {number} [value]   Skill value after the check.
 * @property {string} [name]    Name of the Ability.
 * @property {number} [ticks]   Ticks of the Ability after this one.
 * @property {number} [cost]    Ticks the Ability needs.
 */

export default class ExperienceWizard extends HandlebarsApplicationMixin(DocumentSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["troubleshooters", "tt-experience"],
    position: { width: 640, height: 680 },
    viewPermission: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER,
    sheetConfig: false, ownershipConfig: false,
    window: { resizable: true, contentClasses: ["standard-form"] },
    form: { handler: ExperienceWizard.#onSubmit },
    actions: { nextStep: ExperienceWizard.#onStep, previousStep: ExperienceWizard.#onStep, finish: ExperienceWizard.#onFinish }
  };

  /** @override */
  static PARTS = {
    main: { template: "systems/troubleshooters/templates/experience-wizard.hbs", scrollable: [""] },
    footer: { template: "templates/generic/form-footer.hbs" }
  };

  /** Opens the character's window, or brings it to the front. */
  static open(actor) {
    const wizard = Object.values(actor.apps).find(app => app instanceof ExperienceWizard) ?? new ExperienceWizard({ document: actor });
    return wizard.render({ force: true });
  }

  /** Choices that haven't been submitted, so they survive a render when the character changes. */
  #draft = {};

  #busy = false;

  /** @override */
  get title() {
    return game.i18n.format("TROUBLESHOOTERS.Experience.Title", { name: this.document.name });
  }

  /**
   * A Skill ticked by hand after the first step brings the window back to it.
   * @returns {{source: string, results: ExperienceResult[]}}
   */
  get #state() {
    const { source = "tick", results = [] } = this.document.getFlag("troubleshooters", "experience") ?? {};
    const ticked = Object.values(this.document.system.skills).some(skill => skill.tick);
    return { source: ticked ? "tick" : source, results };
  }

  /** Abilities that still need ticks. */
  get #abilities() {
    return this.document.itemTypes.ability.filter(({ system }) => !system.learned && (system.ticks < system.cost));
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { source, results } = this.#state;
    const used = usedTargets(source, results);
    const skills = skillOptions().map(({ value: id, label }) => ({ id, label, ...this.document.system.skills[id] }));
    const abilities = this.#abilities.map(({ id, name, system }) => ({ id, system,
      label: game.i18n.format("TROUBLESHOOTERS.Experience.Ability", { name, ticks: system.ticks, cost: system.cost }) }));
    const ticked = skills.filter(skill => skill.tick).map(skill => {
      const name = `use.${skill.id}`;
      const uses = ["check", ...OTHER_USES.filter(id => (id !== "language") || (skill.id === "languages"))]
        .map(id => ({ id, label: game.i18n.localize(`TROUBLESHOOTERS.Experience.Use.${id}`) }));
      const learn = abilities.filter(({ system }) => system.learningSkills.has(skill.id)).map(({ id, label }) => ({ id, label,
        // One experience tick per Ability, whichever Skill it comes from.
        locked: used.has(id) || skills.some(other => (other !== skill) && (this.#draft[`use.${other.id}`] === id)) }));
      uses.splice(1, 0, ...learn);
      return { ...skill, name, uses: uses.map(use => ({ ...use, selected: use.id === this.#draft[name] })) };
    });
    const targets = [...skills.map(({ id, label, value }) => ({ id,
      label: game.i18n.format("TROUBLESHOOTERS.Experience.SkillValue", { skill: label, value }) })), ...abilities];
    const free = targets.map(({ id, label }) => ({ id, label, used: used.has(id), picked: used.has(id) || !!this.#draft[`free.${id}`] }));
    const picked = free.filter(target => target.picked && !target.used).length;
    return Object.assign(context, {
      steps: EXPERIENCE_SOURCES.map(id => ({ id, current: id === source })),
      hint: `TROUBLESHOOTERS.Experience.Hint.${(source === "tick") && !ticked.length ? "noTicks" : source}`,
      ticked: source === "tick" && ticked, free: source === "free" && free,
      rewards: source === "reward" && targets.map(target => ({ ...target, selected: target.id === this.#draft.reward })),
      results: results.filter(result => result.source === source).map(resultText),
      buttons: this.#buttons(source, source === "tick" ? ticked.length : picked)
    });
  }

  /**
   * @param {string} source
   * @param {number} count  Ticks ready to be used. They have to be used before the next step.
   */
  #buttons(source, count) {
    const label = id => game.i18n.format(`TROUBLESHOOTERS.Experience.${id}`, { count });
    const back = { type: "button", action: "previousStep", icon: "fa-solid fa-arrow-left", label: label("Back") };
    if ( source === "reward" ) return [back, { type: "button", action: "finish", icon: "fa-solid fa-check", label: label("Finish") }];
    const main = count ? { type: "submit", icon: "fa-solid fa-dice-d10", label: label("UseTicks") }
      : { type: "button", action: "nextStep", icon: "fa-solid fa-arrow-right", label: label(`Next.${source}`) };
    return source === "free" ? [back, main] : [main];
  }

  /** @override */
  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    this.#draft = new foundry.applications.ux.FormDataExtended(this.form).object;
    this.render();
  }

  /** @this {ExperienceWizard} */
  static #onStep(_event, { dataset: { action } }) {
    const { source, results } = this.#state;
    const next = EXPERIENCE_SOURCES[EXPERIENCE_SOURCES.indexOf(source) + (action === "nextStep" ? 1 : -1)];
    return this.document.setFlag("troubleshooters", "experience", { source: next, results });
  }

  /** @this {ExperienceWizard} */
  static async #onFinish() {
    await this.document.update({ "flags.troubleshooters.experience": null });
    return this.close();
  }

  /**
   * Uses the chosen ticks of the current step. A second click while the dice are rolled does nothing.
   * @this {ExperienceWizard}
   */
  static async #onSubmit(_event, _form, { object }) {
    if ( this.#busy ) return;
    this.#busy = true;
    try {
      const { source } = this.#state;
      const chosen = Object.entries(object).map(([name, value]) => [...name.split("."), value]);
      let picks;
      if ( source === "tick" ) picks = chosen.map(([, skill, use]) => ({ skill, use }));
      else if ( source === "free" ) picks = chosen.filter(([, , picked]) => picked).map(([, target]) => ({ target }));
      else picks = [{ target: object.reward }];
      await this.#useTicks(source, picks);
    } finally {
      this.#busy = false;
    }
  }

  /**
   * Rolls the Experience checks, adds the ticks to Abilities and posts all results in one message.
   * @param {string} source
   * @param {{skill?: string, use?: string, target?: string}[]} picks  A ticked Skill and its use, or what gets the tick.
   */
  async #useTicks(source, picks) {
    const actor = this.document;
    const { results } = this.#state;
    const used = usedTargets(source, results);
    const abilities = this.#abilities;
    const changes = {};
    const items = [];
    const rolls = [];
    const added = [];
    for ( const { skill, use, target = use === "check" ? skill : use } of picks ) {
      // The character can have changed since the window was drawn.
      if ( skill && !actor.system.skills[skill].tick ) continue;
      const ability = abilities.find(({ id }) => id === target);
      if ( used.has(target) && (ability || (source === "free")) ) continue;
      if ( OTHER_USES.includes(use) ) added.push({ source, type: use, target: skill });
      else if ( ability ) {
        const { cost, ticks } = ability.system;
        items.push({ _id: target, "system.ticks": ticks + 1 });
        added.push({ source, type: "ability", target, name: ability.name, ticks: ticks + 1, cost });
      }
      else if ( target in actor.system.skills ) {
        const old = actor.system.skills[target].value;
        const roll = await new Roll("1d100").evaluate();
        const increase = roll.total >= old ? await new Roll("1d6").evaluate() : null;
        const value = skillAfterExperience(old, roll.total, increase?.total ?? 0);
        rolls.push(...[roll, increase].filter(Boolean));
        changes[`system.skills.${target}.value`] = value;
        added.push({ source, type: "check", target, old, roll: roll.total, value });
      }
      else continue;
      if ( skill ) changes[`system.skills.${skill}.tick`] = false;
      used.add(target);
    }
    this.#draft = {};
    if ( !added.length ) return this.render();
    await actor.update({ ...changes, "flags.troubleshooters.experience": { source, results: [...results, ...added] } });
    if ( items.length ) await actor.updateEmbeddedDocuments("Item", items);
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }), rolls, sound: rolls.length ? CONFIG.sounds.dice : null,
      content: paragraphs(game.i18n.localize(`TROUBLESHOOTERS.Experience.Step.${source}`), ...added.map(resultText))
    });
  }
}

/**
 * @param {ExperienceResult} result
 * @returns {string}
 */
function resultText({ type, target, old, roll, value, name, ticks, cost }) {
  if ( type === "ability" ) {
    return game.i18n.format(`TROUBLESHOOTERS.Experience.Result.${ticks < cost ? "ability" : "abilityDone"}`, { name, ticks, cost });
  }
  const id = type === "check" ? (value > old ? "rises" : "stays") : type;
  return game.i18n.format(`TROUBLESHOOTERS.Experience.Result.${id}`, {
    skill: game.i18n.localize(`TROUBLESHOOTERS.Skill.${target}`), old, roll, increase: value - old, value
  });
}
