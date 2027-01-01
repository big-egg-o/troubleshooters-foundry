/**
 * Entry point: registers data models and sheets.
 * @module troubleshooters
 */

import CastData from "./data/cast.mjs";
import CastSheet from "./apps/cast-sheet.mjs";
import GearKitData from "./data/gear-kit.mjs";
import { onPreCreateItem } from "./data/cast-only.mjs";
import { HELP_QUERY, onHelpQuery, onHotbarDrop } from "./abilities.mjs";
import AbilityData from "./data/ability.mjs";
import ComplicationData from "./data/complication.mjs";
import ItemSheet from "./apps/item-sheet.mjs";
import TroubleshootersCombat, { TroubleshootersCombatant } from "./documents/combat.mjs";
import DirectorCharacterData from "./data/director-character.mjs";
import DirectorCharacterSheet from "./apps/director-character-sheet.mjs";
import { onRenderChatMessage, onUpdateActor } from "./dice/task-check.mjs";
import { configureConditions, onChangeExhausted } from "./conditions.mjs";
import { onChangeActiveEffect, onChangeChatMessage, onRenderAttackMessage } from "./dice/attack.mjs";
import { onRenderPoolMessage } from "./dice/vitality.mjs";
import { onRenderActorDirectory } from "./apps/actor-directory.mjs";

Hooks.once("init", () => {
  configureConditions();
  CONFIG.Combat.documentClass = TroubleshootersCombat;
  CONFIG.Combatant.documentClass = TroubleshootersCombatant;
  CONFIG.Actor.dataModels.cast = CastData;
  CONFIG.Actor.dataModels.directorCharacter = DirectorCharacterData;
  CONFIG.Item.dataModels.gearKit = GearKitData;
  CONFIG.Item.dataModels.ability = AbilityData;
  CONFIG.Item.dataModels.complication = ComplicationData;
  CONFIG.Actor.trackableAttributes.cast = { bar: ["vitality"], value: ["storyPoints"] };
  CONFIG.Actor.trackableAttributes.directorCharacter = { bar: ["vitality"], value: [] };
  const sheets = foundry.applications.apps.DocumentSheetConfig;
  sheets.registerSheet(Actor, "troubleshooters", CastSheet, {
    types: ["cast"], makeDefault: true, label: "TROUBLESHOOTERS.Sheet.Cast"
  });
  sheets.registerSheet(Actor, "troubleshooters", DirectorCharacterSheet, {
    types: ["directorCharacter"], makeDefault: true, label: "TROUBLESHOOTERS.Sheet.DirectorCharacter"
  });
  sheets.registerSheet(Item, "troubleshooters", ItemSheet, {
    types: ["gearKit", "ability", "complication"], makeDefault: true, label: "TROUBLESHOOTERS.Sheet.Item"
  });
  CONFIG.queries[HELP_QUERY] = onHelpQuery;
  game.settings.register("troubleshooters", "smartButtons", {
    name: "TROUBLESHOOTERS.Settings.SmartButtons.Name", hint: "TROUBLESHOOTERS.Settings.SmartButtons.Hint",
    scope: "world", config: true, type: new foundry.data.fields.BooleanField({ initial: true })
  });
  Hooks.on("hotbarDrop", onHotbarDrop);
  Hooks.on("preCreateItem", onPreCreateItem);
  Hooks.on("renderChatMessageHTML", onRenderChatMessage);
  Hooks.on("renderChatMessageHTML", onRenderPoolMessage);
  Hooks.on("renderChatMessageHTML", onRenderAttackMessage);
  Hooks.on("createChatMessage", onChangeChatMessage);
  Hooks.on("renderActorDirectory", onRenderActorDirectory);
  Hooks.on("updateChatMessage", onChangeChatMessage);
  Hooks.on("deleteChatMessage", onChangeChatMessage);
  Hooks.on("updateActor", onUpdateActor);
  Hooks.on("createActiveEffect", onChangeActiveEffect);
  Hooks.on("deleteActiveEffect", onChangeActiveEffect);
  Hooks.on("createActiveEffect", onChangeExhausted);
  Hooks.on("updateActiveEffect", onChangeExhausted);
});
