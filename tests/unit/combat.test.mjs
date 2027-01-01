// @vitest-environment happy-dom
/* global ChatMessage, document, game */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { create, messages, user } from "../helpers/foundry.mjs";

const { default: TroubleshootersCombat, TroubleshootersCombatant } = await import("../../module/documents/combat.mjs");
const { onRenderChatMessage } = await import("../../module/dice/task-check.mjs");

/** Rolls initiative for one combatant and returns the stored number. */
async function initiativeOf(actor) {
  const combat = new TroubleshootersCombat();
  combat.combatants = new Map([["one", { isOwner: true, name: "Lee", actor }]]);
  combat.updateEmbeddedDocuments = vi.fn();
  await combat.rollInitiative("one");
  return combat.updateEmbeddedDocuments.mock.calls[0][1][0].initiative;
}

function director(skills, initiative = null) {
  return { type: "directorCharacter", statuses: new Set(), getFlag: vi.fn(), setFlag: vi.fn(),
    system: { basic: 45, initiative, skills, attacks: [] } };
}

let total;
beforeEach(() => {
  game.combat = {};
  vi.stubGlobal("Roll", class { async evaluate() { return { total }; } });
});

it("counts a combatant as defeated for as long as they are Out Cold", () => {
  const combatant = new TroubleshootersCombatant();
  combatant.actor = { statuses: new Set(["outCold"]) };
  expect(combatant.isDefeated).toBe(true);
  combatant.actor.statuses.clear();
  expect(combatant.isDefeated).toBe(false);
});

it("adds Long Reach for a slotted gear kit only", async () => {
  total = 32;
  const system = { slotted: true, weaponTags: new Set(["longReach"]) };
  const actor = { type: "cast", statuses: new Set(), getFlag: vi.fn(), itemTypes: { gearKit: [{ system }] },
    system: { skills: { alertness: { tick: true, value: 65 } } } };
  expect(await initiativeOf(actor)).toBe(7);
  system.slotted = false;
  expect(await initiativeOf(actor)).toBe(5);
});

it("ticks Alertness when a Cast Character rolls Initiative", async () => {
  total = 32;
  const actor = { type: "cast", statuses: new Set(), getFlag: vi.fn(), itemTypes: { gearKit: [] }, update: vi.fn(),
    system: { skills: { alertness: { tick: false, value: 65 } } } };
  await initiativeOf(actor);
  expect(actor.update).toHaveBeenCalledExactlyOnceWith({ "system.skills.alertness.tick": true });
});

it("ends Surprised with the character's own turn, but not when that turn is skipped", async () => {
  const actor = { statuses: new Set(["surprised"]), toggleStatusEffect: vi.fn() };
  await new TroubleshootersCombat()._onEndTurn({ actor }, { skipped: true });
  expect(actor.toggleStatusEffect).not.toHaveBeenCalled();
  await new TroubleshootersCombat()._onEndTurn({ actor }, { skipped: false });
  expect(actor.toggleStatusEffect).toHaveBeenCalledExactlyOnceWith("surprised", { active: false });
});

it("heals everyone when the fight ends and names who is still Out Cold, but not the dead", async () => {
  vi.stubGlobal("CONFIG", { specialStatusEffects: { DEFEATED: "dead" } });
  const fighter = (name, value, ...statuses) => ({ actor: { name, isOwner: true, statuses: new Set(statuses), update: vi.fn(),
    system: { vitality: { value, max: 5 } } } });
  const fighters = [fighter("Ann", 2), fighter("Bo", 0, "outCold"), fighter("Cy", 5, "outCold"), fighter("Di", 0, "outCold", "dead")];
  new TroubleshootersCombat()._onDelete.call({ combatants: fighters }, {}, user.id);
  await vi.waitFor(() => expect(create).toHaveBeenCalledOnce());
  expect(fighters.map(({ actor }) => actor.update.mock.calls.length)).toEqual([1, 1, 0, 0]);
  const { content } = create.mock.calls[0][0];
  expect(content).toContain("Ann is back to 5 Vitality");
  expect(content).toContain("Still Out Cold: Bo and Cy.");
});

describe("Initiative changed during a round", () => {
  let combat;
  const order = () => combat.turns.toSorted(combat._sortCombatants).map(c => c.id).join("");

  /** Changes a number the way Foundry does: first _preUpdate, then the stored values. */
  async function change(id, initiative) {
    const combatant = combat.turns.find(c => c.id === id);
    const changed = { initiative };
    await combatant._preUpdate(changed, {}, {});
    Object.assign(combatant, changed);
  }

  beforeEach(() => {
    combat = Object.assign(new TroubleshootersCombat(), { started: true, round: 1, turn: 1 });
    combat.turns = Object.entries({ A: 12, B: 9, C: 6, D: 3 }).map(([id, initiative]) =>
      Object.assign(new TroubleshootersCombatant(), { id, initiative, parent: combat }));
  });

  it.each([["A", 4, "BCAD"], ["B", 1, "ACDB"], ["B", 15, "BACD"]])("keeps the place of %s until the next round when it becomes %i", async (id, value, next) => {
    await change(id, value);
    expect(combat.turns.find(c => c.id === id).initiative).toBe(value);
    expect(order()).toBe("ABCD");
    combat.round = 2;
    expect(order()).toBe(next);
  });
  it("keeps the first place when the number changes twice", async () => {
    await change("B", 2);
    await change("B", 1);
    expect(order()).toBe("ABCD");
  });
  it("moves someone who has not started their turn at once", async () => {
    await change("C", 1);
    expect(order()).toBe("ABDC");
  });
  it("lets everyone raised above the current character act right after them, highest first", async () => {
    await change("C", 15);
    await change("D", 20);
    expect(order()).toBe("ABDC");
    combat.round = 2;
    expect(order()).toBe("DCAB");
  });
  it("puts someone back in order when a raised number drops again", async () => {
    await change("D", 15);
    expect(order()).toBe("ABDC");
    await change("D", 1);
    expect(order()).toBe("ABCD");
  });
  it("forgets a kept place when Initiative is rolled again before the fight starts", async () => {
    await change("A", 1);
    Object.assign(combat, { started: false, round: 0, turn: null });
    await change("A", 7);
    combat.round = 1;
    expect(order()).toBe("BACD");
  });
});

describe("Director Character initiative", () => {
  it("rolls Alertness when it is listed, and the Basic Skill otherwise", async () => {
    total = 58;
    expect(await initiativeOf(director([{ name: " alertness", value: 65 }]))).toBe(13);
    expect(create.mock.calls[0][0][0].content).toContain("Alertness 65%");
    expect(await initiativeOf(director([{ name: "Charm", value: 65 }]))).toBe(8);
  });
  it("applies pips from Conditions and uses up the Bad Karma penalty", async () => {
    total = 32;
    const actor = director([{ name: "Alertness", value: 65 }]);
    expect(await initiativeOf(actor)).toBe(5);
    expect(actor.setFlag).not.toHaveBeenCalled();
    actor.statuses.add("terrified");
    expect(await initiativeOf(actor)).toBe(2);
    actor.statuses.clear();
    actor.getFlag.mockReturnValue(true);
    expect(await initiativeOf(actor)).toBe(2);
    expect(actor.setFlag).toHaveBeenCalledExactlyOnceWith("troubleshooters", "badKarma", false);
  });
  it("plays one dice sound when several combatants roll", async () => {
    total = 32;
    const combat = new TroubleshootersCombat();
    const combatant = initiative => ({ isOwner: true, name: "Lee", actor: director([], initiative) });
    combat.combatants = new Map([["preset", combatant(6)], ["one", combatant()], ["two", combatant()]]);
    combat.updateEmbeddedDocuments = vi.fn();
    await combat.rollInitiative(["preset", "one", "two"]);
    // Foundry adds its dice sound to a roll unless the message has a sound of its own, even null.
    expect(create.mock.calls[0][0].filter(m => m.rolls && !("sound" in m))).toHaveLength(1);
  });
  it("keeps a preset number even with Alertness", async () => {
    expect(await initiativeOf(director([{ name: "Alertness", value: 65 }], 6))).toBe(6);
  });
});

describe("flipping Initiative", () => {
  const warn = vi.fn();
  let actor, combat, combatant;

  /** Rolls a 72 against Alertness 45, which gives Initiative 2 and can be flipped to 27, and posts the card. */
  async function rollCard() {
    total = 72;
    create.mockClear();
    await combat.rollInitiative("one");
    const [data] = create.mock.calls[0][0];
    const message = { ...data, isContentVisible: true, isOwner: true, getFlag: (_scope, key) => data.flags.troubleshooters[key], update: vi.fn() };
    messages.contents.push(message);
    return message;
  }

  function render(message) {
    const html = document.createElement("div");
    html.innerHTML = message.content;
    onRenderChatMessage(message, html);
    return html;
  }

  async function press(html) {
    const button = html.querySelector("[data-flip='points']");
    button.click();
    await vi.waitFor(() => expect(button.disabled).toBe(false), { interval: 5 });
  }

  beforeEach(() => {
    actor = { type: "cast", isOwner: true, statuses: new Set(), getFlag: vi.fn(), update: vi.fn(), itemTypes: { gearKit: [], complication: [] },
      system: { storyPoints: 4, skills: { alertness: { tick: true, value: 45 } } } };
    combatant = { id: "one", isOwner: true, name: "Lee", actor, players: [], update: vi.fn() };
    combat = Object.assign(new TroubleshootersCombat(), { id: "fight", round: 0, combatant: null, combatants: new Map([["one", combatant]]),
      updateEmbeddedDocuments: vi.fn(async (_type, [{ initiative }]) => { combatant.initiative = initiative; }) });
    game.combats = new Map([["fight", combat]]);
    vi.stubGlobal("ui", { notifications: { warn } });
    vi.stubGlobal("ChatMessage", { ...ChatMessage, getSpeakerActor: () => actor });
  });

  it("shows the new Initiative, takes the Story Points and changes the tracker", async () => {
    actor.itemTypes.gearKit = [{ system: { slotted: true, weaponTags: new Set(["longReach"]) } }];
    const message = await rollCard();
    const html = render(message);
    expect(html.textContent).toContain("Flip to 27 (Initiative 11):");
    expect(html.querySelectorAll("[data-action='bindTaskCheck'], [data-action='rerollTaskCheck']")).toHaveLength(0);
    await press(html);
    expect(actor.update).toHaveBeenCalledExactlyOnceWith({ "system.storyPoints": 2 });
    expect(combatant.update).toHaveBeenCalledExactlyOnceWith({ initiative: 11 });
    expect(message.update.mock.calls[0][0].content).toContain("Initiative 11");
  });

  it.each([
    ["the next turn has started", () => { combat.round = 1; combat.combatant = combatant; }],
    ["the number was changed in the tracker", () => { combatant.initiative = 5; }],
    ["Initiative was rolled again with the same result", rollCard]
  ])("is refused once %s", async (_reason, change) => {
    const message = await rollCard();
    const html = render(message);
    await change();
    await press(html);
    expect(warn).toHaveBeenCalledExactlyOnceWith("TROUBLESHOOTERS.Initiative.FlipClosed", { localize: true });
    expect(actor.update).not.toHaveBeenCalled();
    expect(combatant.update).not.toHaveBeenCalled();
    expect(render(message).querySelector(".tt-flip")).toBeNull();
  });

  it("makes the character's active player the author when the Director rolls, unless the combatant is hidden", async () => {
    user.isGM = true;
    vi.stubGlobal("ChatMessage", { ...ChatMessage, getWhisperRecipients: () => ["gm"] });
    combatant.players = [{ id: "away", active: false, character: actor }, { id: "other", active: true }, { id: "own", active: true, character: actor }];
    expect((await rollCard()).author).toBe("own");
    combatant.hidden = true;
    expect((await rollCard()).author).toBeUndefined();
  });
});
