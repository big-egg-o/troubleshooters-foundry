/**
 * Keeps gear kits, Abilities and Complications on Cast Characters only.
 * @module data/cast-only
 */

/**
 * Refuses to create an item on any actor but a Cast Character, with a warning.
 * Items in the sidebar or a compendium have no actor and are allowed.
 * @param {Item} item  The item about to be created.
 * @returns {boolean|void}  false to refuse.
 */
export function onPreCreateItem(item) {
  if ( !item.actor || (item.actor.type === "cast") ) return;
  ui.notifications.warn(`TROUBLESHOOTERS.CastOnly.${item.type}`, { localize: true });
  return false;
}
