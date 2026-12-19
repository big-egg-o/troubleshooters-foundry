/**
 * Keeps an item type on Cast Characters only.
 * @module data/cast-only
 */

/**
 * Refuses to create the item on any actor but a Cast Character, with a warning.
 * Items in the sidebar or a compendium have no actor and are allowed.
 * @param {Item} item           The item about to be created.
 * @param {string} warning      Localization key of the warning.
 * @returns {boolean|void}      false to refuse.
 */
export function refuseUnlessCast(item, warning) {
  if ( item.actor && (item.actor.type !== "cast") ) {
    ui.notifications.warn(warning, { localize: true });
    return false;
  }
}
