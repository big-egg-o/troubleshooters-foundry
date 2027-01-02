// @vitest-environment happy-dom
/* global ChatMessage, document, game */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { confirm, create, input, localize, renderSheet, renderWizard, rollTotals, settings, user } from "../helpers/foundry.mjs";
import { onCardAction } from "../../module/chat.mjs";
import { SKILL_IDS } from "../../module/rules/lists.mjs";

const { default: CastSheet } = await import("../../module/apps/cast-sheet.mjs");
const { default: ItemSheet } = await import("../../module/apps/item-sheet.mjs");
const { default: DirectorSheet } = await import("../../module/apps/director-character-sheet.mjs");
const { onRenderActorDirectory } = await import("../../module/apps/actor-directory.mjs");
const { default: ExperienceWizard } = await import("../../module/apps/experience-wizard.mjs");
const { changeStoryPointsFor } = await import("../../module/story-points.mjs");
const { onRenderChatMessage, renderCard, rollTaskCheck } = await import("../../module/dice/task-check.mjs");

describe("sheet autosave", () => {
  it.each([CastSheet, DirectorSheet, ItemSheet])("refreshes %s when a bounded edit leaves the document unchanged", async Sheet => {
    const sheet = new Sheet();
    sheet.render = vi.fn();
    sheet.result = {};
    expect(await sheet._processSubmitData()).toBe(sheet.result);
    expect(sheet.render).toHaveBeenCalledOnce();
    sheet.result = { updated: {} };
    expect(await sheet._processSubmitData()).toBe(sheet.result);
    expect(sheet.render).toHaveBeenCalledOnce();
  });
});

describe("character sheets", () => {
  it("shows gear tags and skills being learned without reordering embedded documents", async () => {
    const sheet = new CastSheet();
    const kit = { id: "sabre", name: "Sabre", sort: 2, system: { weaponTags: new Set(["longReach", "cutting"]), tags: "Rare", signature: true, notes: "Old" } };
    const gearKit = Object.freeze([kit, { id: "bag", name: "Bag", sort: 1, system: {} }]);
    const ability = [{ name: "Quick study", system: { learningSkills: new Set(["rangedCombat", "agility"]), ticks: 3, cost: 5 } }];
    sheet.document = {
      type: "cast", statuses: new Set(), itemTypes: { gearKit, ability, complication: [] },
      system: { skills: Object.fromEntries(SKILL_IDS.map(id => [id, { value: 15 }])) }
    };
    const form = await renderSheet(sheet);
    expect(form.querySelector(".tt-kit-name").textContent).toBe("Bag");
    expect(form.querySelector(".tt-kit-tags").textContent).toBe("Cutting, Long Reach, Rare");
    expect(form.querySelector('[data-item-id="bag"]').textContent).not.toContain("Signature Gadget");
    expect(form.querySelector('[data-item-id="sabre"]').textContent).toContain("Signature Gadget");
    expect(form.querySelector('[data-item-id="sabre"] .tt-item-notes').textContent).toBe("Old");
    expect(form.querySelector(".tt-learning").textContent).toBe("Agility, Ranged Combat");
    expect(form.querySelector('[aria-label="Edit Sabre"]').dataset.action).toBe("editItem");
    expect(form.textContent).toContain("3/5 ticks");
  });

  it.each([["cast", CastSheet], ["directorCharacter", DirectorSheet]])("renders navigable read-only pages for %s", async (type, Sheet) => {
    const sheet = new Sheet();
    sheet.document = {
      type, statuses: new Set(["outCold", "intoxicated"]), itemTypes: { gearKit: [], ability: [], complication: [] },
      effects: [{ statuses: new Set(["intoxicated"]), getFlag: () => 3 }],
      system: {
        storyPoints: 12, skills: type === "cast" ? Object.fromEntries(SKILL_IDS.map(id => [id, { value: 15 }])) : [],
        schema: { fields: { attacks: { element: { fields: {} } } } }
      }
    };
    const form = sheet.element = await renderSheet(sheet);
    expect(form.querySelector('[data-kind="recovery"]').disabled).toBe(true);
    // The Cast sheet has a counter for Intoxicated.
    expect(Array.from(form.querySelectorAll('[data-action="dropCondition"]'), button => button.textContent.trim()))
      .toEqual(type === "cast" ? ["Out Cold"] : ["Intoxicated", "Out Cold"]);
    if ( type === "cast" ) {
      expect(form.querySelectorAll('[data-action="rollSkill"]')).toHaveLength(SKILL_IDS.length);
      expect(form.querySelector('[data-step="1"]').disabled).toBe(true);
      expect(Array.from(form.querySelectorAll("output"), output => output.textContent)).toEqual(["0", "3"]);
      const step = (id, by) => form.querySelector(`[data-condition="${id}"][data-step="${by}"]`).disabled;
      expect([step("exhausted", -1), step("exhausted", 1), step("intoxicated", -1), step("intoxicated", 1)])
        .toEqual([true, false, false, true]);
    }
    sheet._toggleDisabled(true);
    expect(form.querySelector('[name="name"]').disabled).toBe(true);
    expect(form.querySelector('[data-kind="damage"]').disabled).toBe(true);
    for ( const { id } of Sheet.TABS.sheet.tabs ) {
      expect(form.querySelector(`button[data-tab="${id}"]`).disabled).toBe(false);
      expect(form.querySelector(`.tab[data-tab="${id}"]`)).toBeTruthy();
    }
  });
});

describe("Director tools", () => {
  it("adds the two directory buttons once and only for the GM", () => {
    const html = document.createElement("div");
    html.innerHTML = '<header class="header-actions"></header>';
    onRenderActorDirectory(null, html);
    expect(html.querySelectorAll("button")).toHaveLength(0);
    user.isGM = true;
    onRenderActorDirectory(null, html);
    onRenderActorDirectory(null, html);
    expect(html.querySelectorAll("button")).toHaveLength(2);
  });

  it("only deletes the confirmed row, even if another editor changes the list", async () => {
    const warn = vi.fn();
    vi.stubGlobal("ui", { notifications: { warn } });
    const row = { name: "Pistol" };
    const actor = { system: { attacks: [row] }, update: vi.fn() };
    const sheet = { document: actor, submit: vi.fn() };
    const remove = () => DirectorSheet.DEFAULT_OPTIONS.actions.deleteRow.call(sheet, null,
      { dataset: { list: "attacks", index: "0" } });
    confirm.mockResolvedValueOnce(false);
    await remove();
    expect(actor.update).not.toHaveBeenCalled();
    confirm.mockImplementationOnce(() => {
      actor.system.attacks.unshift({ name: "New attack" });
      return true;
    });
    await remove();
    expect(warn).toHaveBeenCalledOnce();
    expect(actor.update).not.toHaveBeenCalled();
    // Any update to the actor, such as lost Vitality, makes Foundry build the same rows again.
    confirm.mockImplementationOnce(() => {
      actor.system.attacks = structuredClone(actor.system.attacks);
      return true;
    });
    await remove();
    expect(actor.update).toHaveBeenCalledWith({ "system.attacks": [row] });
  });

  it("saves a pending edit before adding a row", async () => {
    const actor = { system: { attacks: [{ name: "Old" }] }, update: vi.fn() };
    const submit = async () => { actor.system.attacks = [{ name: "New" }]; };
    await DirectorSheet.DEFAULT_OPTIONS.actions.addRow.call({ document: actor, submit }, null, { dataset: { list: "attacks" } });
    expect(actor.update).toHaveBeenCalledWith({ "system.attacks": [{ name: "New" }, {}] });
  });
});

describe("Story Points", () => {
  it("posts the actual gain after the cap, escaping the character's name", async () => {
    input.mockResolvedValueOnce({ reason: "gain.captured", amount: 9 });
    const actor = { name: "A & B", system: { storyPoints: 11 }, update: vi.fn() };
    await changeStoryPointsFor(actor);
    expect(actor.update).toHaveBeenCalledWith({ "system.storyPoints": 12 });
    expect(create.mock.calls[0][0].content).toContain("A &amp; B gains 1 Story Point");
  });

  it("keeps an unaffordable cost open and lets the user correct it", async () => {
    input.mockImplementationOnce(({ content, render }) => {
      const element = document.createElement("form");
      element.innerHTML = content + '<button data-action="ok"></button>';
      render(null, { element });
      const reason = element.querySelector("select");
      const amount = element.querySelector("input");
      const ok = element.querySelector("button");
      const warned = () => element.querySelector("output").classList.contains("tt-warning");
      expect(ok.disabled).toBe(true);
      amount.value = "1";
      amount.dispatchEvent(new Event("input"));
      expect(ok.disabled).toBe(true);
      expect(warned()).toBe(false);
      reason.value = "spend.major";
      reason.dispatchEvent(new Event("change"));
      expect(ok.disabled).toBe(true);
      expect(warned()).toBe(true);
      amount.value = "1";
      amount.dispatchEvent(new Event("input"));
      expect(ok.disabled).toBe(false);
      expect(element.querySelector("output").textContent).toContain("1 → 0");
      return null;
    });
    const actor = { name: "Sam", system: { storyPoints: 1 }, update: vi.fn() };
    await changeStoryPointsFor(actor);
    expect(actor.update).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});

describe("experience wizard", () => {
  /** A character that applies its updates, as Foundry would. */
  function character(ticks = [], abilities = []) {
    const skills = Object.fromEntries(SKILL_IDS.map(id => [id, { tick: ticks.includes(id), value: 15 }]));
    const ability = abilities.map(([id, learningSkills, ticks = 0]) => ({ id, name: id,
      system: { learned: false, cost: 5, ticks, learningSkills: new Set(learningSkills) } }));
    const actor = { name: "Sam", system: { skills }, itemTypes: { ability }, experience: null, getFlag: () => actor.experience };
    actor.update = vi.fn(async changes => {
      for ( const [path, value] of Object.entries(changes) ) {
        const [, , id, field] = path.split(".");
        if ( path.startsWith("flags.") ) actor.experience = value;
        else skills[id][field] = value;
      }
    });
    actor.setFlag = vi.fn(async (_scope, _key, value) => { actor.experience = value; });
    actor.updateEmbeddedDocuments = vi.fn();
    return actor;
  }

  const { actions, form: { handler } } = ExperienceWizard.DEFAULT_OPTIONS;
  const submit = (wizard, object) => handler.call(wizard, null, null, { object });
  const step = (wizard, action) => actions[action].call(wizard, null, { dataset: { action } });
  const current = ({ steps }) => steps.find(({ current }) => current).id;

  it("rolls all ticked skills together, clears their ticks and then offers the free ticks", async () => {
    const actor = character(["agility", "vehicles"]);
    const wizard = new ExperienceWizard({ document: actor });
    const { form } = await renderWizard(wizard);
    expect([...form.querySelectorAll("select")].map(select => select.name)).toEqual(["use.agility", "use.vehicles"]);
    rollTotals(10, 73, 4);
    await submit(wizard, { "use.agility": "check", "use.vehicles": "check" });
    expect(actor.system.skills.agility).toEqual({ tick: false, value: 15 });
    expect(actor.system.skills.vehicles).toEqual({ tick: false, value: 19 });
    expect(create).toHaveBeenCalledOnce();
    expect(create.mock.calls[0][0].rolls).toHaveLength(3);
    expect((await renderWizard(wizard)).context.buttons.map(({ action }) => action)).toEqual(["nextStep"]);
    await step(wizard, "nextStep");
    expect(current((await renderWizard(wizard)).context)).toBe("free");
  });

  it("gives each skill one free tick, also after the window was closed, and rewards without a limit", async () => {
    const actor = character();
    actor.experience = { source: "free", results: [{ source: "tick", type: "check", target: "agility", old: 15, roll: 1, value: 15 }] };
    const wizard = new ExperienceWizard({ document: actor });
    rollTotals(20, 3, 20, 1);
    await submit(wizard, { "free.agility": true, "free.charm": false });
    await submit(wizard, { "free.agility": true });
    expect(actor.system.skills.agility.value).toBe(18);
    expect(create).toHaveBeenCalledOnce();
    const reopened = new ExperienceWizard({ document: actor });
    const { form } = await renderWizard(reopened);
    expect([...form.querySelectorAll("input:disabled")].map(field => field.name)).toEqual(["free.agility"]);
    await step(reopened, "nextStep");
    await submit(reopened, { reward: "agility" });
    expect(actor.system.skills.agility.value).toBe(19);
    await actions.finish.call(reopened);
    expect(actor.experience).toBeNull();
  });

  it("offers an Ability to its learning skills and only one of them can use it", async () => {
    const actor = character(["melee", "status", "languages"], [["judo", ["melee", "status"]], ["other", ["charm"]]]);
    const wizard = new ExperienceWizard({ document: actor });
    const { form } = await renderWizard(wizard);
    const options = name => [...wizard.form.querySelector(`[name="use.${name}"]`).options];
    expect(options("melee").map(({ value }) => value)).toEqual(["check", "judo", "drop"]);
    expect(options("languages").map(({ value }) => value)).toEqual(["check", "language", "drop"]);
    form.querySelector('[name="use.melee"]').value = "judo";
    wizard._onChangeForm();
    await renderWizard(wizard);
    expect(options("melee").find(({ value }) => value === "judo").selected).toBe(true);
    expect(options("status").find(({ value }) => value === "judo").disabled).toBe(true);
    await submit(wizard, { "use.melee": "judo", "use.status": "judo", "use.languages": "drop" });
    expect(actor.updateEmbeddedDocuments).toHaveBeenCalledExactlyOnceWith("Item", [{ _id: "judo", "system.ticks": 1 }]);
    expect(actor.system.skills.melee).toEqual({ tick: false, value: 15 });
    expect(actor.system.skills.status.tick).toBe(true);
    expect(actor.system.skills.languages).toEqual({ tick: false, value: 15 });
  });

  it("goes back to the ticked skills when one is ticked later and keeps the free picks locked", async () => {
    const actor = character();
    actor.experience = { source: "reward", results: [{ source: "free", type: "check", target: "charm", old: 15, roll: 1, value: 15 }] };
    const wizard = new ExperienceWizard({ document: actor });
    actor.system.skills.search.tick = true;
    expect(current((await renderWizard(wizard)).context)).toBe("tick");
    await submit(wizard, { "use.search": "drop" });
    await step(wizard, "nextStep");
    const { context } = await renderWizard(wizard);
    expect(context.free.filter(({ used }) => used).map(({ id }) => id)).toEqual(["charm"]);
  });
});

describe("experience ticks", () => {
  function character(tick = false) {
    return { type: "cast", statuses: new Set(), itemTypes: { gearKit: [] }, update: vi.fn(), getFlag: vi.fn(),
      system: { storyPoints: 4, skills: { search: { tick, value: 45 } } } };
  }

  it("ticks a rolled skill, but not one whose roll was cancelled", async () => {
    const actor = character();
    input.mockResolvedValueOnce(null);
    await rollTaskCheck(actor, { label: "Search", skill: 45, skillId: "search" });
    expect(actor.update).not.toHaveBeenCalled();
    rollTotals(73);
    input.mockResolvedValueOnce({});
    await rollTaskCheck(actor, { label: "Search", skill: 45, skillId: "search" });
    expect(actor.update).toHaveBeenCalledExactlyOnceWith({ "system.skills.search.tick": true });
  });

  it("clears an unfinished post-session phase when play goes on", async () => {
    const actor = character(true);
    actor.getFlag.mockImplementation((_scope, key) => key === "experience" ? { source: "reward", results: [] } : undefined);
    rollTotals(73);
    input.mockResolvedValueOnce({});
    await rollTaskCheck(actor, { label: "Search", skill: 45, skillId: "search" });
    expect(actor.update).toHaveBeenCalledExactlyOnceWith({ "flags.troubleshooters.experience": null });
  });
});

describe("task checks and chat", () => {
  it("uses the previewed pips on the roll and reports Karma at the cap", async () => {
    const actor = { type: "cast", statuses: new Set(["stunned"]), system: { storyPoints: 12 }, getFlag: vi.fn() };
    rollTotals(22);
    input.mockImplementationOnce(({ content, render }) => {
      const element = document.createElement("form");
      element.innerHTML = content;
      const difficulty = element.querySelector('[name="difficulty"]');
      expect(difficulty.querySelector("[selected]").value).toBe("0");
      difficulty.value = "0";
      render(null, { element });
      const preview = element.querySelector("output");
      expect(preview.textContent).toContain("Net pips −2");
      difficulty.value = "5";
      element.dispatchEvent(new Event("input"));
      expect(preview.textContent).toContain("Net pips +3");
      return Object.fromEntries(new FormData(element));
    });
    await rollTaskCheck(actor, { label: "Agility", skill: 65 });
    const card = create.mock.calls[0][0];
    expect(card.flags.troubleshooters.check.pips).toBe(3);
    expect(card.content).toContain(localize("TROUBLESHOOTERS.Check.KarmaAtCap"));
    expect(card.content).not.toContain("+1 Story Point");
  });

  it("posts the check with the chosen chat mode", async () => {
    settings.messageMode = "gm";
    rollTotals(41);
    input.mockResolvedValueOnce({ difficulty: "0" });
    await rollTaskCheck({ type: "directorCharacter", statuses: new Set(), getFlag: vi.fn() }, { label: "Defence", skill: 45 });
    expect(create.mock.calls[0][1]).toEqual({ messageMode: "gm" });
  });

  it.each([["this fight", true, 0], ["an earlier fight", false, -2]])("fills in the pips for a wound from %s", async (_when, current, pips) => {
    game.combat = { id: "now" };
    const wound = { statuses: new Set(["wounded"]), start: { combat: current ? game.combat : { id: "before" } } };
    const actor = { type: "cast", statuses: new Set(["wounded"]), effects: [wound], getFlag: vi.fn() };
    input.mockResolvedValueOnce(null);
    await rollTaskCheck(actor, { label: "Charm", skill: 65 });
    const { content } = input.mock.calls[0][0];
    expect(content.includes("Wounded −2")).toBe(pips < 0);
  });

  it.each([["defence", 1], ["attack", 0]])("knocks the character Prone on Bad Karma for an unlinked %s", async (kind, times) => {
    const actor = { type: "directorCharacter", statuses: new Set(), getFlag: vi.fn(), setFlag: vi.fn(), toggleStatusEffect: vi.fn() };
    rollTotals(77);
    input.mockResolvedValueOnce({ difficulty: "0" });
    await rollTaskCheck(actor, { kind, label: "Defence", skill: 45 });
    expect(actor.toggleStatusEffect).toHaveBeenCalledTimes(times);
  });

  it("displays automated tags and escaped notes without changing the stored weapon", async () => {
    const kit = { id: "sabre", name: "Sabre", system: { damage: 3, slotted: true, weaponTags: new Set(["cutting", "longReach"]), tags: "<rare>" } };
    const actor = {
      type: "cast", statuses: new Set(), getFlag: vi.fn(), itemTypes: { gearKit: [kit] }, items: new Map([[kit.id, kit]])
    };
    rollTotals(41);
    input.mockResolvedValueOnce({ weapon: kit.id, difficulty: "0" });
    await rollTaskCheck(actor, { kind: "attack", label: "Melee", skill: 65 });
    const card = create.mock.calls[0][0];
    expect(card.content).toContain("Cutting, Long Reach, &lt;rare&gt;");
    expect(card.flags.troubleshooters.check.weapon).toEqual({
      name: kit.name, damage: 3, tags: "<rare>", tagIds: ["cutting", "longReach"]
    });
  });

  it("offers only slotted weapons for the Combat Skill, and explains Terrified for attacks", async () => {
    const kit = (id, slotted, weaponSkill = "") => ({ id, name: id, system: { damage: 3, slotted, weaponSkill } });
    const actor = { type: "cast", statuses: new Set(["terrified"]), getFlag: vi.fn(), itemTypes: { gearKit: [kit("Spear", false), kit("Dagger", true), kit("Sword", true, "melee"), kit("Pistol", true, "rangedCombat")] } };
    const hint = localize("TROUBLESHOOTERS.Check.TerrifiedHint");
    await rollTaskCheck(actor, { kind: "attack", label: "Melee", skill: 65, skillId: "melee" });
    await rollTaskCheck(actor, { kind: "defence", label: "Melee", skill: 65 });
    const [attack, defence] = input.mock.calls.map(([dialog]) => dialog.content);
    expect(attack).toContain("Dagger (3dX), [Sword (3dX)]");
    expect(attack).not.toMatch(/Spear|Pistol/);
    expect(attack).toContain(hint);
    expect(defence).not.toContain(hint);
    actor.itemTypes.gearKit.push(kit("Axe", true, "melee"));
    await rollTaskCheck(actor, { kind: "attack", label: "Melee", skill: 65, skillId: "melee" });
    expect(input.mock.calls[2][0].content).toContain("Dagger (3dX), Sword (3dX), Axe (3dX)");
  });

  it("reminds that the character is Out Cold", async () => {
    const actor = { name: "Sam", type: "cast", statuses: new Set(["outCold"]), getFlag: vi.fn() };
    await rollTaskCheck(actor, { label: "Charm", skill: 65 });
    actor.statuses.clear();
    await rollTaskCheck(actor, { label: "Charm", skill: 65 });
    expect(input.mock.calls.map(([{ content }]) => content.includes("Sam is Out Cold"))).toEqual([true, false]);
  });

  it("reminds of a Prone target on attacks that can be ranged", async () => {
    vi.stubGlobal("fromUuidSync", () => ({ actor: { statuses: new Set(["prone"]) } }));
    const actor = { type: "directorCharacter", statuses: new Set(), getFlag: vi.fn() };
    for ( const skillId of ["rangedCombat", "melee"] ) {
      await rollTaskCheck(actor, { kind: "attack", label: "Attack", skill: 65, skillId, attack: { target: "Token.x", name: "Sam" } });
    }
    const [ranged, melee] = input.mock.calls.map(([{ content }]) => content.includes("Sam is Prone"));
    expect([ranged, melee]).toEqual([true, false]);
  });

  it("says when an attack empties or jams the weapon, but not on an aimed shot", async () => {
    const card = changes => renderCard({ label: "Rifle", kind: "attack", skill: 65, pips: 0, roll: 29, weapon: { name: "Rifle", tags: "Reload (9–0)" }, ...changes });
    const [empty, jammed] = ["Empty", "Jammed"].map(id => localize(`TROUBLESHOOTERS.Check.Weapon.${id}`));
    expect(await card()).toContain(empty);
    expect(await card({ roll: 92, flipped: 29 })).toContain(empty);
    expect(await card({ roll: 80, flipped: 8 })).not.toContain(empty);
    const badKarma = await card({ roll: 99 });
    expect(badKarma).toContain(jammed);
    expect(badKarma).not.toContain(empty);
    expect(await card({ aimed: true })).not.toContain(empty);
  });

  describe("aimed shot", () => {
    const actor = { type: "directorCharacter", statuses: new Set(), getFlag: vi.fn(), setFlag: vi.fn() };
    const attack = { target: "Token.x", name: "Sam", defences: [] };
    const shoot = async (initiative, data) => {
      const combatant = { initiative, update: vi.fn() };
      game.combat = { getCombatantsByActor: () => [combatant] };
      rollTotals(41);
      input.mockResolvedValueOnce({ difficulty: "0", ...data });
      await rollTaskCheck(actor, { kind: "attack", label: "Rifle", skill: 65, attack });
      return combatant;
    };

    it("adds 2 pips to other modifiers and a die, and lowers Initiative, even on a miss", async () => {
      const combatant = await shoot(9, { aimed: true, circumstances: "2", extraDice: "2" });
      const { content, flags: { troubleshooters: { check } } } = create.mock.calls[0][0];
      expect(check).toMatchObject({ pips: 4, attack: { extraDice: 3 } });
      expect(combatant.update).toHaveBeenCalledExactlyOnceWith({ initiative: 7 });
      expect(content).toContain("Initiative drops to 7.");
      expect((await shoot(1, { aimed: true })).update).toHaveBeenCalledExactlyOnceWith({ initiative: 0 });
    });
    it("leaves Initiative alone without it, and is closed at Initiative 0 and for melee", async () => {
      expect((await shoot(9, {})).update).not.toHaveBeenCalled();
      await shoot(0, {});
      expect(input.mock.calls[1][0].content).toContain(localize("TROUBLESHOOTERS.Check.Aimed.NeedsInitiative"));
      await rollTaskCheck(actor, { kind: "attack", label: "Melee", skill: 65, skillId: "melee" });
      expect(input.mock.calls[2][0].content).not.toContain(localize("TROUBLESHOOTERS.Check.Aimed.Label"));
    });
  });

  it.each([[true, "unlucky ", 1], [true, "Crude", 0], [false, "Unlucky", 0]])("offers the Flip into a failure to the Director of an Unlucky character only (GM %s, %s)", async (isGM, name, buttons) => {
    rollTotals(38);
    input.mockResolvedValueOnce({ difficulty: "0" });
    await rollTaskCheck({ type: "cast", statuses: new Set(), getFlag: vi.fn() }, { label: "Charm", skill: 65 });
    const { content } = create.mock.calls[0][0];
    user.isGM = isGM;
    const html = document.createElement("div");
    html.innerHTML = content;
    vi.stubGlobal("ChatMessage", { ...ChatMessage, getSpeakerActor: () => ({ itemTypes: { complication: [{ name }] } }) });
    onRenderChatMessage({ isContentVisible: true, isOwner: true, whisper: [], getFlag: () => ({}) }, html);
    expect(html.querySelectorAll("[data-action='flipTaskCheck']")).toHaveLength(buttons);
  });

  it.each([
    ["counts a Director Character's Flip", 2, [], "Flip (2 left)", 1],
    ["still flips with none left", 0, [], "Flip (0 left)", null],
    ["leaves the Flips alone for an attack in Mortal Peril", 2, ["mortalPeril"], "Free", null]
  ])("%s", async (_name, value, statuses, label, left) => {
    rollTotals(75);
    input.mockResolvedValueOnce({ difficulty: "0" });
    const actor = { type: "directorCharacter", statuses: new Set(statuses), getFlag: vi.fn(), update: vi.fn(),
      itemTypes: { complication: [] }, system: { flips: { value, max: 2 } } };
    await rollTaskCheck(actor, { kind: "attack", label: "Axe", skill: 65 });
    const { content, flags } = create.mock.calls[0][0];
    const html = document.createElement("div");
    html.innerHTML = content;
    vi.stubGlobal("ChatMessage", { ...ChatMessage, getSpeakerActor: () => actor });
    const message = { isContentVisible: true, isOwner: true, getFlag: (_scope, key) => flags.troubleshooters[key], update: vi.fn() };
    onRenderChatMessage(message, html);
    const button = html.querySelector("[data-flip='free']");
    expect(button.textContent).toBe(label);
    button.click();
    await vi.waitFor(() => expect(message.update).toHaveBeenCalledOnce(), { interval: 5 });
    expect(actor.update.mock.calls).toEqual(left === null ? [] : [[{ "system.flips.value": left }]]);
  });

  it.each([[75, "Flip to 57 (Success)"], [46, "Flip to 64 (Higher success, only matters in an opposed check)"]])("says what a Flip of %s against 65%% gives", async (total, text) => {
    rollTotals(total);
    input.mockResolvedValueOnce({ difficulty: "0" });
    await rollTaskCheck({ type: "cast", statuses: new Set(), getFlag: vi.fn() }, { label: "Charm", skill: 65 });
    expect(create.mock.calls[0][0].content).toContain(text);
  });

  it("offers every option only without smart buttons, and flips an attack in Mortal Peril for free (p. 95, p. 106)", async () => {
    const ids = async changes => {
      const html = document.createElement("div");
      html.innerHTML = await renderCard({ label: "Sneak", kind: "attack", skill: 45, pips: 0, roll: 73, storyPoints: true, ...changes });
      return [...html.querySelectorAll(".tt-flip button")].map(({ dataset }) => dataset.flip ?? dataset.reroll);
    };
    const rerolls = ["points", "focused", "free"];
    expect(await ids()).toEqual(["points"]);
    expect(await ids({ freeFlip: true })).toEqual(["free"]);
    settings.smartButtons = false;
    expect(await ids()).toEqual(["points", "ability", "free", ...rerolls]);
    expect(await ids({ roll: 75 })).toEqual(rerolls);
    expect(await ids({ freeFlip: true })).toEqual(["free", ...rerolls]);
    expect(await ids({ storyPoints: false })).toEqual(["free"]);
  });

  it("gives 3 Story Points for a failure because of a Complication and 2 for a bind", async () => {
    const check = { roll: 33, skill: 65, label: "Charm", storyPoints: true, karmaPoints: 1 };
    const actor = { isOwner: true, system: { storyPoints: 4 }, update: vi.fn() };
    vi.stubGlobal("ChatMessage", { ...ChatMessage, getSpeakerActor: () => actor });
    for ( const [reason, points, text] of [["complication", 7, "because of a Complication"], ["bind", 6, "to get into a bind"]] ) {
      const message = { isContentVisible: true, isOwner: true, whisper: [], getFlag: () => check, update: vi.fn() };
      const html = document.createElement("div");
      html.innerHTML = `<button data-action="bindTaskCheck" data-reason="${reason}"></button>`;
      onRenderChatMessage(message, html);
      html.querySelector("button").click();
      await vi.waitFor(() => expect(message.update).toHaveBeenCalledOnce());
      expect(actor.update).toHaveBeenLastCalledWith({ "system.storyPoints": points });
      expect(message.update.mock.calls[0][0].content).toContain(text);
      expect(message.update.mock.calls[0][0].content).not.toContain("bindTaskCheck");
    }
  });

  describe("reroll", () => {
    const warn = vi.fn();
    let actor;

    /** Presses a reroll button on the card of a check, and returns the card's update. */
    async function reroll(check, id, total) {
      settings.smartButtons = false;
      rollTotals(total);
      vi.stubGlobal("ui", { notifications: { warn } });
      vi.stubGlobal("ChatMessage", { ...ChatMessage, getSpeakerActor: () => actor });
      const message = { isContentVisible: true, isOwner: true, getFlag: () => check, update: vi.fn() };
      const html = document.createElement("div");
      html.innerHTML = await renderCard(check);
      onRenderChatMessage(message, html);
      const button = html.querySelector(`[data-reroll='${id}']`);
      button.click();
      await vi.waitFor(() => expect(button.disabled).toBe(false), { interval: 5 });
      return message.update.mock.calls[0]?.[0];
    }

    beforeEach(() => {
      actor = { name: "Sam", isOwner: true, update: vi.fn(), getFlag: vi.fn(), setFlag: vi.fn(), toggleStatusEffect: vi.fn(),
        system: { storyPoints: 4, skills: { willpower: { value: 55 } } } };
    });

    it("waits for the dice of Dice So Nice, and then leaves a card alone that someone else has rerolled", async () => {
      const check = { label: "Charm", skill: 45, pips: 0, roll: 97, flipped: null, storyPoints: true };
      const animateRoll = vi.fn(async () => {
        await new Promise(resolve => setTimeout(resolve, 10));
        check.rerolled = 97;
      });
      game.dice3d = { animateRoll };
      expect(await reroll(check, "points", 33)).toBeUndefined();
      expect(animateRoll).toHaveBeenCalledOnce();
      expect(actor.update).not.toHaveBeenCalled();
    });

    it("replaces a flipped roll, keeps the pips and offers a Flip but no second reroll", async () => {
      const update = await reroll({ label: "Charm", skill: 45, pips: 2, roll: 97, flipped: 79, storyPoints: true }, "points", 53);
      expect(actor.update).toHaveBeenCalledExactlyOnceWith({ "system.storyPoints": 2 });
      expect(update["flags.troubleshooters.check"]).toMatchObject({ roll: 53, flipped: null, rerolled: 79, pips: 2 });
      expect(update.content).toContain("The first result was 79.");
      expect(update.content).toContain("Flip to 35 (Success)");
      expect(update.content).not.toContain("rerollTaskCheck");
    });

    it("rolls and ticks Willpower at +2 pips plus the Condition pips for Focused", async () => {
      const update = await reroll({ label: "Charm", skill: 45, pips: -5, conditionPips: -2, roll: 97, flipped: null, storyPoints: true }, "focused", 53);
      expect(actor.update.mock.calls).toEqual([[{ "system.storyPoints": 3 }], [{ "system.skills.willpower.tick": true }]]);
      expect(update["flags.troubleshooters.check"]).toMatchObject({ label: "Willpower", skill: 55, pips: 0 });
    });

    it("gives a Story Point for Karma on the new roll after paying the cost", async () => {
      actor.system.storyPoints = 12;
      await reroll({ label: "Charm", skill: 45, pips: 0, roll: 97, flipped: null, storyPoints: true }, "points", 33);
      expect(actor.update).toHaveBeenCalledExactlyOnceWith({ "system.storyPoints": 11 });
    });

    it("changes nothing without enough Story Points", async () => {
      actor.system.storyPoints = 1;
      expect(await reroll({ label: "Charm", skill: 45, pips: 0, roll: 97, flipped: null, storyPoints: true }, "points", 33)).toBeUndefined();
      expect(actor.update).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledOnce();
    });

    it("stands the defender up only if the replaced Bad Karma knocked them down", async () => {
      const check = { label: "Agility", kind: "defence", skill: 45, pips: 0, roll: 77, flipped: null, storyPoints: true };
      await reroll({ ...check, knockedProne: false }, "free", 23);
      expect(actor.toggleStatusEffect).not.toHaveBeenCalled();
      await reroll({ ...check, knockedProne: true }, "free", 23);
      expect(actor.toggleStatusEffect).toHaveBeenCalledExactlyOnceWith("prone", { active: false });
    });

    it("moves the penalty for Bad Karma on an attack to the new roll", async () => {
      const check = { label: "Melee", kind: "attack", skill: 45, pips: 0, flipped: null, storyPoints: true };
      actor.getFlag.mockReturnValue(true);
      await reroll({ ...check, roll: 77 }, "free", 23);
      expect(actor.setFlag).toHaveBeenLastCalledWith("troubleshooters", "badKarma", false);
      actor.getFlag.mockReturnValue(false);
      await reroll({ ...check, roll: 78 }, "free", 88);
      expect(actor.setFlag).toHaveBeenLastCalledWith("troubleshooters", "badKarma", true);
    });
  });

  it("blocks competing clicks on one message until the action finishes", async () => {
    const message = {};
    const first = document.createElement("button");
    const second = document.createElement("button");
    const pending = Promise.withResolvers();
    const competing = vi.fn();
    onCardAction(first, message, () => pending.promise);
    onCardAction(second, message, competing);
    first.click();
    second.click();
    expect(first.disabled).toBe(true);
    expect(competing).not.toHaveBeenCalled();
    pending.resolve(null);
    await pending.promise;
    expect(first.disabled).toBe(false);
    second.click();
    expect(competing).toHaveBeenCalledOnce();
  });
});
