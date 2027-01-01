import { describe, expect, it } from "vitest";

import {
  ATTACK, KARMA, OPPOSED, canFlip, canReroll, canUseAbility, evaluateTaskCheck, finalOutcome, flipRoll, initiativeFromCheck, karmaEffect,
  resolveAttack, resolveOpposed
} from "../../module/rules/task-check.mjs";

describe("evaluateTaskCheck", () => {
  it("succeeds at or under the Skill without pips", () => {
    expect(evaluateTaskCheck({ roll: 45, skill: 45 }).success).toBe(true);
    expect(evaluateTaskCheck({ roll: 46, skill: 45 }).success).toBe(false);
  });
  it("Up pips succeed on a ones digit within the pips, even above the Skill", () => {
    expect(evaluateTaskCheck({ roll: 81, skill: 45, pips: 2 }).success).toBe(true);
    expect(evaluateTaskCheck({ roll: 83, skill: 45, pips: 2 }).success).toBe(false);
  });
  it("Down pips fail on a ones digit within the pips, even under the Skill", () => {
    expect(evaluateTaskCheck({ roll: 12, skill: 75, pips: -2 }).success).toBe(false);
    expect(evaluateTaskCheck({ roll: 13, skill: 75, pips: -2 }).success).toBe(true);
  });
  it("never applies pips to a ones digit of 0", () => {
    expect(evaluateTaskCheck({ roll: 90, skill: 45, pips: 9 }).success).toBe(false);
    expect(evaluateTaskCheck({ roll: 30, skill: 45, pips: -9 }).success).toBe(true);
  });
  it("covers every non-zero ones digit at ±9 net pips", () => {
    expect(evaluateTaskCheck({ roll: 99, skill: 15, pips: 9 }).success).toBe(true);
    expect(evaluateTaskCheck({ roll: 19, skill: 85, pips: -9 }).success).toBe(false);
  });
  it("gives Good Karma on successful doubles and Bad Karma on failed doubles", () => {
    expect(evaluateTaskCheck({ roll: 22, skill: 45 }).karma).toBe(KARMA.GOOD);
    expect(evaluateTaskCheck({ roll: 55, skill: 45 }).karma).toBe(KARMA.BAD);
    expect(evaluateTaskCheck({ roll: 11, skill: 75, pips: -2 }).karma).toBe(KARMA.BAD);
    expect(evaluateTaskCheck({ roll: 23, skill: 45 }).karma).toBeNull();
  });
  it("treats 100 as a roll of 100 with no Karma", () => {
    expect(evaluateTaskCheck({ roll: 100, skill: 99 })).toMatchObject({ success: false, karma: null });
    expect(evaluateTaskCheck({ roll: 100, skill: 106 }).success).toBe(true);
  });
});

describe("flipRoll", () => {
  it("swaps tens and ones, including single digits", () => {
    expect(flipRoll(73)).toBe(37);
    expect(flipRoll(29)).toBe(92);
    expect(flipRoll(5)).toBe(50);
    expect(flipRoll(10)).toBe(1);
  });
  it("keeps 100 as 100", () => {
    expect(flipRoll(100)).toBe(100);
  });
  it("re-evaluates pips on the flipped roll (D-005)", () => {
    expect(evaluateTaskCheck({ roll: 82, skill: 45, pips: -2 }).success).toBe(false);
    expect(evaluateTaskCheck({ roll: flipRoll(82), skill: 45, pips: -2 }).success).toBe(true);
  });
});

describe("canFlip", () => {
  it("offers a Flip of an initiative check only if it raises Initiative", () => {
    const initiative = {};
    expect(canFlip({ roll: 72, skill: 45, initiative })).toBe(true);
    expect(canFlip({ roll: 78, skill: 45, initiative })).toBe(false);
    expect(canFlip({ roll: 34, skill: 65, initiative })).toBe(false);
    expect(canFlip({ roll: 29, skill: 65, initiative })).toBe(false);
    expect(canFlip({ roll: 29, skill: 65, initiative }, true)).toBe(true);
    expect(canFlip({ roll: 97, skill: 45, initiative }, true)).toBe(true);
    expect(canFlip({ roll: 79, skill: 45, initiative }, true)).toBe(false);
  });
  it("offers a Flip of a success when the Skill caps its Tens (D-007)", () => {
    expect(canFlip({ roll: 91, skill: 45, pips: 2, initiative: {} })).toBe(true);
    expect(canFlip({ roll: 81, skill: 10, pips: 1, initiative: {} })).toBe(true);
  });
  it("offers a Flip into a success or a higher success (p. 82)", () => {
    expect(canFlip({ roll: 73, skill: 45 })).toBe(true);
    expect(canFlip({ roll: 75, skill: 45 })).toBe(false);
    expect(canFlip({ roll: 82, skill: 45, pips: -2 })).toBe(true);
    expect(canFlip({ roll: 34, skill: 65 })).toBe(true);
    expect(canFlip({ roll: 43, skill: 65 })).toBe(false);
    expect(canFlip({ roll: 5, skill: 45 })).toBe(false);
    expect(canFlip({ roll: 5, skill: 45, pips: 2 })).toBe(false);
    expect(canFlip({ roll: 27, skill: 65, pips: 2 })).toBe(true);
  });
  it("checks the pips against the Ones of the flipped number (p. 80, D-005)", () => {
    expect(canFlip({ roll: 28, skill: 15, pips: 2 })).toBe(true);
    expect(canFlip({ roll: 28, skill: 15 })).toBe(false);
    expect(canFlip({ roll: 51, skill: 45, pips: -5 })).toBe(false);
    expect(canFlip({ roll: 51, skill: 45 })).toBe(true);
  });
  it("lets the Director turn a success into a failure, once", () => {
    expect(canFlip({ roll: 38, skill: 65 })).toBe(false);
    expect(canFlip({ roll: 38, skill: 65 }, true)).toBe(true);
    expect(canFlip({ roll: 38, skill: 65, flipped: 83 }, true)).toBe(false);
    expect(canFlip({ roll: 33, skill: 65 }, true)).toBe(false);
    expect(canFlip({ roll: 75, skill: 45 }, true)).toBe(false);
  });
  it("offers it once, and not on doubles, 100 or a bind", () => {
    expect(canFlip({ roll: 73, skill: 45, flipped: 37 })).toBe(false);
    expect(canFlip({ roll: 77, skill: 45 })).toBe(false);
    expect(canFlip({ roll: 100, skill: 45 })).toBe(false);
    expect(canFlip({ roll: 34, skill: 65, bind: true })).toBe(false);
  });
});

describe("canReroll", () => {
  const failed = { roll: 73, skill: 45, flipped: null };

  it("allows one reroll, also after a Flip, and Focused only for a failure", () => {
    expect(canReroll(failed, "points")).toBe(true);
    expect(canReroll({ ...failed, flipped: 37 }, "points")).toBe(true);
    expect(canReroll({ ...failed, rerolled: 90 }, "free")).toBe(false);
    expect(canReroll(failed, "focused")).toBe(true);
    expect(canReroll({ ...failed, flipped: 37 }, "focused")).toBe(false);
  });

  it("refuses checks failed on purpose and Initiative", () => {
    expect(canReroll({ ...failed, roll: 23, bind: true }, "points")).toBe(false);
    expect(canReroll({ ...failed, initiative: {} }, "points")).toBe(false);
  });
});

describe("canUseAbility", () => {
  const failed = { roll: 75, skill: 45, flipped: null };

  it("turns a failure into a success once, which keeps its number and ends the other options (p. 67, p. 69)", () => {
    expect(canUseAbility(failed, "success")).toBe(true);
    expect(canUseAbility({ ...failed, roll: 23 }, "success")).toBe(false);
    expect(canUseAbility({ ...failed, roll: 23, bind: true }, "success")).toBe(false);
    const succeeded = { ...failed, roll: 73, succeeded: "Judo Master" };
    expect(finalOutcome(succeeded)).toEqual({ roll: 73, success: true });
    for ( const id of ["success", "flip", "reroll"] ) expect(canUseAbility(succeeded, id)).toBe(false);
  });

  it("offers a Flip only when it helps and isn't free already", () => {
    expect(canUseAbility(failed, "flip")).toBe(false);
    expect(canUseAbility({ ...failed, roll: 73 }, "flip")).toBe(true);
    expect(canUseAbility({ ...failed, roll: 73, freeFlip: true }, "flip")).toBe(false);
  });
});

describe("resolveOpposed", () => {
  const ok = roll => ({ roll, success: true });
  const fail = roll => ({ roll, success: false });
  it("is a stalemate when both fail, whatever the rolls", () => {
    expect(resolveOpposed(fail(90), fail(20))).toBe(OPPOSED.STALEMATE);
  });
  it("lets the only success win", () => {
    expect(resolveOpposed(fail(20), ok(60))).toBe(OPPOSED.SECOND);
    expect(resolveOpposed(ok(60), fail(20))).toBe(OPPOSED.FIRST);
  });
  it("lets the higher roll win when both succeed, even one made by pips (D-006)", () => {
    expect(resolveOpposed(ok(81), ok(40))).toBe(OPPOSED.FIRST);
    expect(resolveOpposed(ok(12), ok(13))).toBe(OPPOSED.SECOND);
  });
  it("is a stalemate when both succeed with the same roll", () => {
    expect(resolveOpposed(ok(44), ok(44))).toBe(OPPOSED.STALEMATE);
  });
});

describe("initiativeFromCheck", () => {
  it("adds Tens and Ones on a success", () => {
    expect(initiativeFromCheck({ roll: 57, skill: 65 })).toBe(12);
  });
  it("uses the Ones on a failure, so a failed 40 gives 0", () => {
    expect(initiativeFromCheck({ roll: 72, skill: 45 })).toBe(2);
    expect(initiativeFromCheck({ roll: 40, skill: 15 })).toBe(0);
  });
  it("adds 10 on Good Karma and gives 0 on Bad Karma", () => {
    expect(initiativeFromCheck({ roll: 44, skill: 65 })).toBe(18);
    expect(initiativeFromCheck({ roll: 77, skill: 65 })).toBe(0);
  });
  it("caps the Tens at the Skill's Tens when pips made a high roll succeed (D-007)", () => {
    expect(initiativeFromCheck({ roll: 91, skill: 45, pips: 2 })).toBe(5);
    expect(initiativeFromCheck({ roll: 100, skill: 106 })).toBe(10);
  });
});

describe("resolveAttack", () => {
  const ok = roll => ({ roll, success: true });
  const fail = roll => ({ roll, success: false });
  it("hits on a success when there is no Defence check", () => {
    expect(resolveAttack(ok(40), null)).toBe(ATTACK.HIT);
    expect(resolveAttack(fail(90), null)).toBe(ATTACK.MISS);
  });
  it("hits only by winning against a Defence check", () => {
    expect(resolveAttack(ok(41), fail(80))).toBe(ATTACK.HIT);
    expect(resolveAttack(ok(41), ok(43))).toBe(ATTACK.MISS);
    expect(resolveAttack(ok(60), ok(43))).toBe(ATTACK.HIT);
  });
  it("misses on a tie (stalemate) and when both fail", () => {
    expect(resolveAttack(ok(33), ok(33))).toBe(ATTACK.STALEMATE);
    expect(resolveAttack(fail(90), fail(80))).toBe(ATTACK.MISS);
  });
});

describe("finalOutcome", () => {
  it("uses the flipped outcome once flipped", () => {
    expect(finalOutcome({ roll: 72, skill: 50, flipped: 27 })).toEqual({ roll: 27, success: true });
    expect(finalOutcome({ roll: 72, skill: 50, flipped: null })).toEqual({ roll: 72, success: false });
  });
  it("is a failure once the success was given up for a bind", () => {
    expect(finalOutcome({ roll: 30, skill: 50, bind: true })).toEqual({ roll: 30, success: false });
  });
});

describe("karmaEffect", () => {
  it("keeps the Karma of the roll", () => {
    expect(karmaEffect({ roll: 33, skill: 50 })).toBe(KARMA.GOOD);
    expect(karmaEffect({ roll: 77, skill: 50 })).toBe(KARMA.BAD);
  });
  it("cancels Good Karma once the check is failed on purpose for a bind", () => {
    expect(karmaEffect({ roll: 33, skill: 50, bind: true })).toBeNull();
  });
});
