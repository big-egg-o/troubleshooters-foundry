import { describe, expect, it } from "vitest";
import { skillAfterExperience } from "../../module/rules/experience.mjs";

describe("skillAfterExperience", () => {
  it("raises the Skill by the d6 on a roll equal to or over it", () => {
    expect(skillAfterExperience(63, 73, 5)).toBe(68);
    expect(skillAfterExperience(45, 45, 2)).toBe(47);
  });

  it("keeps the Skill on a lower roll", () => {
    expect(skillAfterExperience(83, 42, 6)).toBe(83);
  });

  it("reaches 106 only from 100 with a roll of 100 and a 6", () => {
    expect(skillAfterExperience(100, 100, 6)).toBe(106);
    expect(skillAfterExperience(101, 100, 6)).toBe(101);
  });
});
