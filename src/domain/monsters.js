/**
 * Monster management and utilities
 */

function clampHp(hp) {
  return Math.max(0, hp);
}

function getMonster(game, monsterId) {
  const map = game.monstersById;
  // Handle both Mongoose Map and plain objects
  if (map && typeof map.get === "function") {
    return map.get(monsterId) || null;
  }
  return map?.[monsterId] || null;
}

function isMonsterOnBattlefield(game, monsterId) {
  return (
    Array.isArray(game.battlefield) && game.battlefield.includes(monsterId)
  );
}

function replaceDeadMonster(game, deadMonsterId) {
  // Remove from battlefield
  const idx = game.battlefield.findIndex((id) => id === deadMonsterId);
  if (idx === -1) return null;

  game.battlefield.splice(idx, 1);

  // Add first reserve monster to same slot (if exists)
  const next = game.reserve.shift();
  if (next) game.battlefield.splice(idx, 0, next);

  return { slotIndex: idx, replacementMonsterId: next || null };
}

function transferPlansFromDeadToNext(
  game,
  deadMonsterId,
  replacementMonsterId,
) {
  if (!replacementMonsterId) return;

  for (const plan of game.plannedAttacks || []) {
    if (!Array.isArray(plan.targets)) continue;
    plan.targets = plan.targets.map((targetId) =>
      targetId === deadMonsterId ? replacementMonsterId : targetId,
    );
  }
}

function allReserveAndBattlefieldCleared(game) {
  // Game ends when no monsters alive on battlefield nor reserve
  const bf = game.battlefield || [];
  const rs = game.reserve || [];

  const aliveOnBf = bf.some((id) => (getMonster(game, id)?.hp || 0) > 0);
  const aliveOnReserve = rs.some((id) => (getMonster(game, id)?.hp || 0) > 0);

  return !aliveOnBf && !aliveOnReserve;
}

function chooseBotTarget(game) {
  const alive = (game.battlefield || []).find(
    (id) => (getMonster(game, id)?.hp || 0) > 0,
  );
  return alive || (game.battlefield || [])[0] || null;
}

function moveUserInTurnOrder(turnOrder, userId, desiredAttackPosition) {
  const currentIndex = turnOrder.findIndex((id) => id === userId);
  if (currentIndex === -1) return turnOrder;

  const nextOrder = [...turnOrder];
  nextOrder.splice(currentIndex, 1);

  const clampedIndex = Math.max(
    0,
    Math.min(nextOrder.length, desiredAttackPosition),
  );
  nextOrder.splice(clampedIndex, 0, userId);

  return nextOrder;
}

module.exports = {
  clampHp,
  getMonster,
  isMonsterOnBattlefield,
  replaceDeadMonster,
  transferPlansFromDeadToNext,
  allReserveAndBattlefieldCleared,
  chooseBotTarget,
  moveUserInTurnOrder,
};
