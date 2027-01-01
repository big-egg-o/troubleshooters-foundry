import { globSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import Handlebars from "handlebars";
import { describe, expect, it } from "vitest";
import { CONDITION_IDS, DIRECTOR_KIND_IDS, PLOT_HOOK_IDS, SKILL_IDS } from "../../module/rules/lists.mjs";
import { ATTACK } from "../../module/rules/task-check.mjs";
import { ABILITY_USES } from "../../module/rules/story-points.mjs";
import { WEAPON_TAG_IDS } from "../../module/rules/weapon-tags.mjs";
import { EXPERIENCE_SOURCES } from "../../module/rules/experience.mjs";
import { POOL_KINDS } from "../../module/rules/dice-pools.mjs";

/** Retain interpolation fields as well as key paths when comparing languages. */
function entries(obj, prefix = "") {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if ( value && (typeof value === "object") ) return entries(value, path);
    if ( (typeof value !== "string") || !value.trim() ) throw new Error(`Empty translation: ${path}`);
    return [[path, (value.match(/\{\w+\}/g) ?? []).sort()]];
  });
}

const translations = file => Object.fromEntries(entries(JSON.parse(readFileSync(file, "utf8"))));
const english = translations("lang/en.json");
const templates = globSync("templates/**/*.hbs");

describe("language files", () => {
  for ( const file of globSync("lang/*.json").filter(path => basename(path) !== "en.json") ) {
    it(`${file} has the same keys and placeholders as English`, () => {
      expect(translations(file)).toEqual(english);
    });
  }

  it("defines the literal keys used by modules and templates", () => {
    for ( const file of [...templates, ...globSync("module/**/*.mjs")] ) {
      const source = readFileSync(file, "utf8");
      for ( const [, key] of source.matchAll(/["']((?:TROUBLESHOOTERS|TYPES)(?:\.\w+)+)["']/g) ) {
        expect(english, file).toHaveProperty([key]);
      }
    }
  });

  it("names dynamic choices on sheets, dialogs and combat cards", () => {
    const groups = {
      Skill: SKILL_IDS, PlotHook: PLOT_HOOK_IDS, Condition: CONDITION_IDS, "Director.Kind": DIRECTOR_KIND_IDS,
      "Vitality.ApplyTo": ["damage", "recovery"], "Attack.Outcome": Object.values(ATTACK),
      WeaponTag: WEAPON_TAG_IDS, "Ability.Use": Object.keys(ABILITY_USES), CastOnly: ["gearKit", "ability", "complication"], Pool: POOL_KINDS, "Pool.Title": POOL_KINDS, "Pool.Flavor": POOL_KINDS,
      "Experience.Step": EXPERIENCE_SOURCES, "Experience.Hint": EXPERIENCE_SOURCES
    };
    for ( const [group, ids] of Object.entries(groups) ) {
      for ( const id of ids ) expect(english).toHaveProperty([`TROUBLESHOOTERS.${group}.${id}`]);
    }
  });
});

describe("Handlebars templates", () => {
  it.each(templates)("compiles %s with the available helpers", file => {
    Handlebars.precompile(readFileSync(file, "utf8"), {
      knownHelpersOnly: true,
      knownHelpers: {
        localize: true, concat: true, checked: true, disabled: true, selectOptions: true, formInput: true,
        and: true, eq: true, not: true, or: true
      }
    });
  });
});
