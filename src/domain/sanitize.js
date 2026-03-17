function sanitizeGameForClient(game, viewerUserId = null) {
  const plain =
    typeof game.toObject === "function"
      ? game.toObject()
      : JSON.parse(JSON.stringify(game));

  const plannedAttacks = Array.isArray(plain.plannedAttacks)
    ? plain.plannedAttacks
    : [];
  const battlefieldIds = Array.isArray(plain.battlefield)
    ? plain.battlefield
    : [];
  const monstersById = plain.monstersById || {};
  const turnOrder = Array.isArray(plain.turnOrder) ? plain.turnOrder : [];

  plain.monsters = battlefieldIds
    .map((monsterId, slotIndex) => {
      const monster = monstersById[monsterId];
      if (!monster) return null;

      return {
        slotIndex,
        monsterId: monster.monsterId,
        name: monster.name,
        imageUrl: monster.imageUrl,
        maxHp: monster.maxHp,
        vpReward: monster.vpReward,
        reward: monster.reward,
      };
    })
    .filter(Boolean);

  plain.reserveCount = Array.isArray(plain.reserve) ? plain.reserve.length : 0;

  const plannedUserIds = new Set(plannedAttacks.map((a) => a.userId));
  const viewerIndex = viewerUserId ? turnOrder.indexOf(viewerUserId) : -1;
  const playersAheadOfYou =
    viewerIndex === -1
      ? null
      : turnOrder
          .slice(0, viewerIndex)
          .filter((userId) => !plannedUserIds.has(userId)).length;

  plain.turn = {
    index: plain.turn?.index ?? 0,
    isYourTurn: viewerUserId
      ? plain.turn?.activeUserId === viewerUserId
      : false,
    playersAheadOfYou,
    playersRemainingThisRound: turnOrder.filter(
      (userId) => !plannedUserIds.has(userId),
    ).length,
  };

  delete plain.plannedAttacks;
  delete plain.pendingTransfers;
  delete plain.turnOrder;
  delete plain.battlefield;
  delete plain.reserve;
  delete plain.monstersById;

  return plain;
}

module.exports = { sanitizeGameForClient };
