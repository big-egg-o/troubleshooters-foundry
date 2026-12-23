import { describe, expect, it } from "vitest";
import { FLIP_COSTS, KARMA_GAIN, changeStoryPoints } from "../../module/rules/story-points.mjs";

describe("changeStoryPoints", () => {
  it("adds Karma points up to the cap of 12", () => {
    expect(changeStoryPoints(4, KARMA_GAIN)).toBe(5);
    expect(changeStoryPoints(12, KARMA_GAIN)).toBe(12);
  });

  it("spends a Flip's cost, down to exactly 0", () => {
    expect(changeStoryPoints(5, -FLIP_COSTS.points)).toBe(3);
    expect(changeStoryPoints(2, -FLIP_COSTS.points)).toBe(0);
  });

  it("refuses a cost the pool can't pay", () => {
    expect(changeStoryPoints(1, -FLIP_COSTS.points)).toBeNull();
  });
});
