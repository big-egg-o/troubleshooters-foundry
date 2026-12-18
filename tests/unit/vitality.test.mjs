import { describe, expect, it } from "vitest";
import { DAMAGE_CHOICES, damageChoices, vitalityAfterDamage, vitalityAfterRecovery, vitalityLoss } from "../../module/rules/vitality.mjs";

const { LOSS, WOUNDED, MORTAL_PERIL } = DAMAGE_CHOICES;

describe("vitalityLoss", () => {
  it("is damage minus Soak, never below 0", () => {
    expect(vitalityLoss(3, 1)).toBe(2);
    expect(vitalityLoss(2, 4)).toBe(0);
  });
});

describe("vitalityAfterDamage", () => {
  it("takes damage minus Soak off Vitality", () => {
    expect(vitalityAfterDamage(5, 3)).toBe(2);
    expect(vitalityAfterDamage(5, 3, 1)).toBe(3);
  });
  it("does nothing when Soak cancels all damage", () => {
    expect(vitalityAfterDamage(5, 2, 4)).toBe(5);
  });
  it("stops at 0", () => {
    expect(vitalityAfterDamage(2, 6)).toBe(0);
  });
});

describe("vitalityAfterRecovery", () => {
  it("adds points up to Max Vitality", () => {
    expect(vitalityAfterRecovery(2, 2, 5)).toBe(4);
    expect(vitalityAfterRecovery(4, 3, 5)).toBe(5);
  });
  it("never lowers Vitality that is above a lowered Max", () => {
    expect(vitalityAfterRecovery(5, 1, 3)).toBe(5);
  });
});

describe("damageChoices", () => {
  it("follows the table of who may take Wounded or Mortal Peril", () => {
    expect(damageChoices("cast")).toEqual([LOSS, WOUNDED, MORTAL_PERIL]);
    expect(damageChoices("directorCharacter", "boss")).toEqual([LOSS, WOUNDED, MORTAL_PERIL]);
    expect(damageChoices("directorCharacter", "lieutenant")).toEqual([LOSS, WOUNDED]);
    expect(damageChoices("directorCharacter", "mook")).toEqual([LOSS]);
    expect(damageChoices("directorCharacter", "")).toEqual([LOSS]);
  });
  it("doesn't offer a Condition the character already has", () => {
    expect(damageChoices("cast", undefined, new Set(["wounded"]))).toEqual([LOSS, MORTAL_PERIL]);
    expect(damageChoices("directorCharacter", "boss", new Set(["wounded", "mortalPeril"]))).toEqual([LOSS]);
  });
});
