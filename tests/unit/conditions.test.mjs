import { describe, expect, it } from "vitest";
import { CHECK_KINDS, checkPenalties } from "../../module/rules/conditions.mjs";

const { ATTACK, DEFENCE, OTHER } = CHECK_KINDS;
const total = check => checkPenalties(check).reduce((sum, { pips }) => sum + pips, 0);

describe("checkPenalties", () => {
  it("is empty without Conditions or Bad Karma", () => {
    expect(checkPenalties({ conditions: new Set(), kind: ATTACK })).toEqual([]);
  });
  it("gives Blinded −5 on attacks, defences, Search and Investigation only", () => {
    const conditions = ["blinded"];
    expect(total({ conditions, kind: ATTACK })).toBe(-5);
    expect(total({ conditions, kind: DEFENCE })).toBe(-5);
    expect(total({ conditions, kind: OTHER, skillId: "search" })).toBe(-5);
    expect(total({ conditions, kind: OTHER, skillId: "charm" })).toBe(0);
  });
  it("gives Stunned −5 on attacks and −2 on other checks", () => {
    expect(total({ conditions: ["stunned"], kind: ATTACK })).toBe(-5);
    expect(total({ conditions: ["stunned"], kind: DEFENCE })).toBe(-2);
  });
  it("limits Frightened and Overburdened to attacks, and Prone to defences", () => {
    expect(total({ conditions: ["frightened", "overburdened"], kind: ATTACK })).toBe(-4);
    expect(total({ conditions: ["frightened", "overburdened", "prone"], kind: OTHER })).toBe(0);
    expect(total({ conditions: ["prone"], kind: DEFENCE })).toBe(-2);
    expect(total({ conditions: ["prone"], kind: DEFENCE, skillId: "agility" })).toBe(0);
  });
  it("counts Wounded only after the fight that caused it", () => {
    expect(total({ conditions: ["wounded"], kind: OTHER, freshWound: true })).toBe(0);
    expect(total({ conditions: ["wounded"], kind: OTHER })).toBe(-2);
  });
  it("adds Conditions together with Bad Karma from the last attack, by ID", () => {
    expect(checkPenalties({ conditions: new Set(["intoxicated", "terrified", "deaf"]), kind: OTHER, badKarma: true }))
      .toEqual([{ id: "intoxicated", pips: -2 }, { id: "terrified", pips: -2 }, { id: "badKarma", pips: -2 }]);
  });
});
