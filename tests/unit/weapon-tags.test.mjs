import { describe, expect, it } from "vitest";
import { POOL_MAX_DICE } from "../../module/rules/dice-pools.mjs";
import { damageWithTags, emptiesWeapon, initiativeWithReach } from "../../module/rules/weapon-tags.mjs";

const plain = { defenceFailed: false, goodKarma: false };

describe("damageWithTags", () => {
  it("adds nothing without a tag that applies", () => {
    expect(damageWithTags(4, [], { defenceFailed: true, goodKarma: true })).toBe(4);
    expect(damageWithTags(4, ["cutting", "precise"], plain)).toBe(4);
  });
  it("adds 1 die for Cutting when the defence failed or was not made", () => {
    expect(damageWithTags(5, ["cutting"], { defenceFailed: true, goodKarma: false })).toBe(6);
  });
  it("adds 2 dice for Precise on Good Karma", () => {
    expect(damageWithTags(4, ["precise"], { defenceFailed: false, goodKarma: true })).toBe(6);
  });
  it("adds both and stops at the most dice a pool can have", () => {
    const hit = { defenceFailed: true, goodKarma: true };
    expect(damageWithTags(4, ["cutting", "precise"], hit)).toBe(7);
    expect(damageWithTags(POOL_MAX_DICE - 1, ["cutting", "precise"], hit)).toBe(POOL_MAX_DICE);
  });
});

describe("initiativeWithReach", () => {
  it("adds 2 with Long Reach", () => {
    expect(initiativeWithReach(7, true)).toBe(9);
    expect(initiativeWithReach(7, false)).toBe(7);
  });
});

describe("emptiesWeapon", () => {
  it.each([
    ["Loud, Reload (9–0)", 28, false], ["Loud, Reload (9–0)", 29, true], ["Loud, Reload (9–0)", 30, true], ["reload (9-0)", 100, true],
    ["Reload (6–0), Loud", 65, false], ["Reload (6–0), Loud", 66, true], ["Reload (0)", 49, false], ["Reload (0)", 50, true],
    ["Swift Reload", 50, false], ["Loud", 50, false], ["", 50, false]
  ])("for %j and a roll of %i is %s", (tags, roll, empty) => {
    expect(emptiesWeapon(tags, "Reload", roll)).toBe(empty);
  });
});
