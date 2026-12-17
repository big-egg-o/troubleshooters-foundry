/**
 * Entry point: registers data models and sheets.
 * @module troubleshooters
 */

import CastData from "./data/cast.mjs";
import CastSheet from "./apps/cast-sheet.mjs";

Hooks.once("init", () => {
  CONFIG.Actor.dataModels.cast = CastData;
  CONFIG.Actor.trackableAttributes.cast = { bar: ["vitality"], value: ["storyPoints"] };
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, "troubleshooters", CastSheet, {
    types: ["cast"], makeDefault: true, label: "TROUBLESHOOTERS.Sheet.Cast"
  });
});
