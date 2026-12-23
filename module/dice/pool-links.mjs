/** A defender can update their actor without owning the attacker's damage message.
 * In that case the result in chat links back to the roll. Only the target's owners
 * can resolve it. A link never grants permission to update a document.
 */
export function appliedRoll(summary, attackId) {
  const id = summary.flags.troubleshooters?.appliedPool;
  if ( !id || !summary.isContentVisible || !summary.author ) return;
  const roll = game.messages.get(id);
  const target = roll?.getFlag("troubleshooters", "pool")?.target;
  if ( attackId && (target?.attackId !== attackId) ) return;
  if ( target && fromUuidSync(target.uuid)?.actor?.testUserPermission(summary.author, "OWNER") ) return roll;
}

/** Original cards and rolls applied by their author use the pool flag. */
export function isApplied(message) {
  const pool = message.getFlag("troubleshooters", "pool");
  if ( pool.applied || !pool.target ) return !!pool.applied;
  return game.messages.contents.some(summary => (summary.flags.troubleshooters?.appliedPool === message.id)
    && (appliedRoll(summary) === message));
}
