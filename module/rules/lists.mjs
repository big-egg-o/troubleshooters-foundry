/**
 * Fixed lists of the game, as language-neutral IDs. Names come from lang/.
 * @module rules/lists
 */

/** The 28 Skills (p. 52). */
export const SKILL_IDS = Object.freeze([
  "agility", "alertness", "charm", "contacts", "credit", "electronics", "endurance", "engineering",
  "entertainment", "humanities", "investigation", "languages", "machinery", "medicine", "melee",
  "prestidigitation", "rangedCombat", "redTape", "science", "search", "security", "sneak", "status",
  "strength", "subterfuge", "survival", "vehicles", "willpower"
]);

/** The 11 Plot Hooks (p. 47–48). */
export const PLOT_HOOK_IDS = Object.freeze([
  "archEnemyOctopus", "doGooder", "exile", "foreign", "friendsInHighPlaces", "iOweYou",
  "lookingForACase", "lookingForAnAdventure", "lookingForThePast", "mediaDarling", "secretService"
]);

/** Lowest Skill value; new characters default to it (p. 50). */
export const SKILL_MIN = 15;

/** Highest possible Skill value (p. 50). */
export const SKILL_MAX = 106;

/** Story Point cap (p. 104). */
export const STORY_POINT_MAX = 12;

/** Story Points at the start of a session (p. 104). */
export const STORY_POINT_START = 4;

/** Gear kits a character can have slotted at the same time (p. 109). */
export const GEAR_KIT_SLOTS = 5;

/** Kinds of Director character, from their adversary tags (p. 206). Blank means unimportant. */
export const DIRECTOR_KIND_IDS = Object.freeze(["mook", "underling", "lieutenant", "boss"]);

/** The Conditions (p. 100–101), and In Cover (p. 92), which changes no numbers. */
export const CONDITION_IDS = Object.freeze([
  "blinded", "deaf", "exhausted", "frightened", "inCover", "intoxicated", "mortalPeril", "onFire", "outCold",
  "overburdened", "paralysed", "prone", "restrained", "stunned", "surprised", "terrified", "wounded"
]);

/** The Conditions that stack (p. 100). */
export const STACKING_CONDITION_IDS = Object.freeze(["exhausted", "intoxicated"]);

/** Most a stacking Condition counts to: a third Exhausted (D-009) or a fourth Intoxicated (p. 100) is Out Cold. */
export const CONDITION_STACK_MAX = 3;

/** Combat Skills a Cast Character attacks with (p. 92). */
export const COMBAT_SKILL_IDS = Object.freeze(["melee", "rangedCombat"]);

/** Skills a Cast Character can defend with: Melee, or Agility against ranged attacks from cover (p. 94). */
export const DEFENCE_SKILL_IDS = Object.freeze(["melee", "agility"]);
