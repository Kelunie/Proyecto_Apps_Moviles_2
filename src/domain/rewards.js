/**
 * Reward distribution system
 * Handles distributing VP, cards, and pieces when monsters are defeated
 */

/**
 * Distribute rewards (VP, cards, pieces) to the killer when a monster dies
 * @param {Object} killer - Player object who delivered final hit
 * @param {Object} monster - Monster object with reward and vpReward fields
 */
function distributeMonsterRewards(killer, monster) {
  // Give victory points
  if (monster.vpReward) {
    killer.victoryPoints += monster.vpReward;
  }

  // Give pieces (currency)
  if (monster.reward?.pieces) {
    killer.pieces += monster.reward.pieces;
  }

  // Give card skill
  if (monster.reward?.card) {
    if (!Array.isArray(killer.cards)) {
      killer.cards = [];
    }
    killer.cards.push(monster.reward.card);
  }
}

/**
 * Create kill announcement for public log
 * @param {Object} killer - Player who delivered final hit
 * @param {Object} monster - Defeated monster
 * @returns {Object} Kill announcement with player name and reward details
 */
function createKillAnnouncement(killer, monster) {
  return {
    monsterId: monster.monsterId,
    monsterName: monster.name,
    killerUserId: killer.userId,
    killerName: killer.name,
    vpReward: monster.vpReward || 0,
    reward: monster.reward || {},
    cardObtained: monster.reward?.card || null,
  };
}

/**
 * Create public log message for kill
 * @param {Object} killer - Player who delivered final hit
 * @param {Object} monster - Defeated monster
 * @returns {Object} Log entry
 */
function createKillLogMessage(killer, monster) {
  return {
    type: "KILL",
    message: `${killer.name} delivered the final hit to ${monster.name} (+${monster.vpReward || 0} VP).`,
    at: Date.now(),
  };
}

module.exports = {
  distributeMonsterRewards,
  createKillAnnouncement,
  createKillLogMessage,
};
