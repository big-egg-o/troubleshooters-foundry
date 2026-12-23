/* global game */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "../helpers/foundry.mjs";

const { default: TroubleshootersCombat, TroubleshootersCombatant } = await import("../../module/documents/combat.mjs");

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
    system: { skills: { alertness: { value: 65 } } } };
  expect(await initiativeOf(actor)).toBe(7);
  system.slotted = false;
  expect(await initiativeOf(actor)).toBe(5);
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
