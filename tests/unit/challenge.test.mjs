import { describe, expect, it } from "vitest";
import { challengeOutcome } from "../../module/rules/challenge.mjs";

describe("challengeOutcome", () => {
  it("reads the table for each number of checks", () => {
    expect([0, 1, 2, 3].map(s => challengeOutcome(3, s))).toEqual(["abysmal", "limited", "good", "great"]);
    expect([0, 1, 2, 3, 4].map(s => challengeOutcome(4, s)))
      .toEqual(["abysmal", "bad", "limited", "good", "great"]);
    expect([0, 1, 2, 3, 4, 5].map(s => challengeOutcome(5, s)))
      .toEqual(["abysmal", "bad", "limited", "limited", "good", "great"]);
  });

  it("returns null outside the table", () => {
    expect(challengeOutcome(3, 4)).toBeNull();
    expect(challengeOutcome(2, 1)).toBeNull();
    expect(challengeOutcome(6, 3)).toBeNull();
  });
});
