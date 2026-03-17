/**
 * Bot AI and automation logic
 */

const GameEvent = require("../models/GameEvent");
const { INITIAL_VICTORY_POINTS } = require("../constants");
const { addCardToPlayer } = require("./cards");
const { chooseBotTarget } = require("./monsters");
const { getPurchasableWeapons } = require("./weapons");

function isBotUserId(userId) {
  return typeof userId === "string" && userId.startsWith("bot_");
}

function addBotsUntilTarget(game, targetPlayers) {
  const existingIds = new Set(game.players.map((p) => p.userId));
  const missing = targetPlayers - game.players.length;

  for (let i = 0; i < missing; i++) {
    let botUserId = `bot_${Math.random().toString(16).slice(2, 10)}`;
    while (existingIds.has(botUserId)) {
      botUserId = `bot_${Math.random().toString(16).slice(2, 10)}`;
    }

    existingIds.add(botUserId);
    game.players.push({
      userId: botUserId,
      name: `Bot ${game.players.length + 1}`,
      victoryPoints: INITIAL_VICTORY_POINTS,
      pieces: 0,
      isBot: true,
      pairId: null,
    });
  }
}

function runBotShopping(game) {
  const ready = new Set(game.shopReadyUserIds || []);
  const purchasable = [...getPurchasableWeapons()].sort(
    (a, b) => (b.cost || 0) - (a.cost || 0),
  );

  for (const player of game.players) {
    if (!player.isBot || ready.has(player.userId)) continue;

    const preferredCard = purchasable.find(
      (card) => (player.victoryPoints || 0) - (card.cost || 0) >= 1,
    );

    if (preferredCard) {
      player.victoryPoints -= preferredCard.cost || 0;
      addCardToPlayer(player, preferredCard.id);
    }

    ready.add(player.userId);
  }

  game.shopReadyUserIds = [...ready];
}

function markBotsReadyForTransfer(game) {
  const ready = new Set(game.transferReadyUserIds || []);
  for (const p of game.players) {
    if (p.isBot) ready.add(p.userId);
  }
  game.transferReadyUserIds = [...ready];
}

async function runBotPlanningUntilHumanOrDone(game) {
  let changed = false;

  while (
    game.phase === "planning" &&
    game.turn?.activeUserId &&
    isBotUserId(game.turn.activeUserId)
  ) {
    const botUserId = game.turn.activeUserId;
    const target = chooseBotTarget(game);
    if (!target) break;

    const idx = game.plannedAttacks.findIndex((a) => a.userId === botUserId);
    const plan = {
      userId: botUserId,
      weaponId: "dagger",
      supportCardIds: [],
      targets: [target],
      createdAt: Date.now(),
    };
    if (idx === -1) game.plannedAttacks.push(plan);
    else game.plannedAttacks[idx] = plan;

    await GameEvent.create({
      gameId: game._id,
      type: "ATTACK_PLANNED",
      byUserId: botUserId,
      payload: {
        weaponId: "dagger",
        supportCardIds: [],
        targets: [target],
        isBot: true,
      },
    });

    const plannedSet = new Set(game.plannedAttacks.map((a) => a.userId));
    const nextPending = game.turnOrder.find((id) => !plannedSet.has(id));
    game.turn.activeUserId = nextPending || null;
    game.turn.index = nextPending
      ? game.turnOrder.findIndex((id) => id === nextPending)
      : game.turnOrder.length;

    changed = true;
  }

  return changed;
}

module.exports = {
  isBotUserId,
  addBotsUntilTarget,
  markBotsReadyForTransfer,
  runBotShopping,
  runBotPlanningUntilHumanOrDone,
};
