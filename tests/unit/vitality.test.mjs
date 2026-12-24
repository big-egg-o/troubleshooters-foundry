import { describe, expect, it } from "vitest";
import {
  DAMAGE_CHOICES, damageChoices, maxVitality, vitalityAfterDamage, vitalityAfterMaxChange, vitalityAfterRecovery, vitalityLoss
} from "../../module/rules/vitality.mjs";

const { LOSS, WOUNDED, MORTAL_PERIL, STUNNED, PARALYSED, RESTRAINED } = DAMAGE_CHOICES;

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

describe("damageChoices with weapon tags", () => {
  it.each([
    [["nonLethal"], [LOSS, WOUNDED], [LOSS, WOUNDED]],
    [["paralytic"], [LOSS, STUNNED, PARALYSED], [LOSS, STUNNED]],
    [["snaring"], [LOSS, RESTRAINED], [LOSS, RESTRAINED]],
    [["paralytic", "nonLethal"], [LOSS, STUNNED, PARALYSED], [LOSS, STUNNED]]
  ])("limits %j for a Cast Character and a Lieutenant, and gives a Mook no choice", (tags, cast, lieutenant) => {
    expect(damageChoices("cast", undefined, new Set(), tags)).toEqual(cast);
    expect(damageChoices("directorCharacter", "lieutenant", new Set(), tags)).toEqual(lieutenant);
    expect(damageChoices("directorCharacter", "mook", new Set(), tags)).toEqual([LOSS]);
  });
  it("lets someone Wounded take Stunned, but not someone Stunned", () => {
    expect(damageChoices("cast", undefined, new Set(["wounded"]), ["paralytic"])).toEqual([LOSS, STUNNED, PARALYSED]);
    expect(damageChoices("cast", undefined, new Set(["stunned"]), ["paralytic"])).toEqual([LOSS, PARALYSED]);
  });
});

describe("maxVitality", () => {
  it("is 4 below 45 and 5 from 45 in Agility or a Combat Skill", () => {
    expect(maxVitality(44, 44, 15)).toBe(4);
    expect(maxVitality(15, 15, 45)).toBe(5);
  });

  it("is 6 when one of them is 65+, 7 when Agility and a Combat Skill both are", () => {
    expect(maxVitality(65, 64, 50)).toBe(6);
    expect(maxVitality(30, 65, 70)).toBe(6);
    expect(maxVitality(68, 15, 84)).toBe(7);
  });

  it("is halved by each Exhausted Condition, rounding down to 0 at the third (D-009)", () => {
    expect([0, 1, 2, 3].map(exhausted => maxVitality(45, 15, 15, exhausted))).toEqual([5, 2, 1, 0]);
    expect([0, 1, 2, 3].map(exhausted => maxVitality(65, 65, 15, exhausted))).toEqual([7, 3, 1, 0]);
  });
});

describe("vitalityAfterMaxChange", () => {
  it("rises by as much as Max rose", () => {
    expect(vitalityAfterMaxChange(3, 5, 6)).toBe(4);
    expect(vitalityAfterMaxChange(5, 5, 7)).toBe(7);
  });

  it("never goes above the new Max", () => {
    expect(vitalityAfterMaxChange(6, 5, 6)).toBe(6);
  });

  it("only drops when above a lower Max", () => {
    expect(vitalityAfterMaxChange(6, 6, 5)).toBe(5);
    expect(vitalityAfterMaxChange(2, 6, 5)).toBe(2);
    expect(vitalityAfterMaxChange(4, 5, 5)).toBe(4);
  });
});
