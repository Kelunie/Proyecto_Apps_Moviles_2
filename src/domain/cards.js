/**
 * Card validation and management
 */

const { ATTACK_CARD_IDS, PLANNING_SUPPORT_CARD_IDS } = require("../constants");
const { getWeapon } = require("./weapons");

function isAttackCardId(cardId) {
  return ATTACK_CARD_IDS.has(cardId);
}

function isPlanningSupportCardId(cardId) {
  return PLANNING_SUPPORT_CARD_IDS.has(cardId);
}

function normalizeSupportCardIds(supportCardIds) {
  if (!Array.isArray(supportCardIds)) return [];
  return [
    ...new Set(supportCardIds.filter((cardId) => typeof cardId === "string")),
  ];
}

function listPlayerCards(player) {
  return Array.isArray(player?.cards) ? player.cards : [];
}

function hasCard(player, cardId) {
  return listPlayerCards(player).includes(cardId);
}

function addCardToPlayer(player, cardId) {
  player.cards = listPlayerCards(player);
  player.cards.push(cardId);
}

function removeOneCardFromPlayer(player, cardId) {
  const cards = listPlayerCards(player);
  const idx = cards.indexOf(cardId);
  if (idx === -1) return false;
  cards.splice(idx, 1);
  player.cards = cards;
  return true;
}

function getConsumedCardIdsForPlan(plan) {
  if (!plan) return [];
  if (Array.isArray(plan.consumedCardIds)) return [...plan.consumedCardIds];

  const consumed = [];
  if (plan.weaponId && plan.weaponId !== "dagger") consumed.push(plan.weaponId);
  if (Array.isArray(plan.supportCardIds)) consumed.push(...plan.supportCardIds);
  return consumed;
}

function refundConsumedCards(player, plan) {
  for (const cardId of getConsumedCardIdsForPlan(plan)) {
    addCardToPlayer(player, cardId);
  }
}

function buildConsumedCardIds(weaponId, supportCardIds) {
  const consumed = [];
  if (weaponId && weaponId !== "dagger") consumed.push(weaponId);
  if (Array.isArray(supportCardIds)) consumed.push(...supportCardIds);
  return consumed;
}

function canPurchaseCard(player, cardId, quantity = 1) {
  const card = getWeapon(cardId);
  if (!card || !card.purchasable) {
    return { ok: false, error: `Card ${cardId} cannot be purchased` };
  }

  const normalizedQuantity = Number(quantity);
  if (!Number.isInteger(normalizedQuantity) || normalizedQuantity <= 0) {
    return { ok: false, error: "quantity must be a positive integer" };
  }

  const totalCost = (card.cost || 0) * normalizedQuantity;
  if ((player.victoryPoints || 0) - totalCost < 1) {
    return {
      ok: false,
      error: `Buying ${normalizedQuantity} ${card.name} would leave player with less than 1 VP`,
    };
  }

  return { ok: true, card, quantity: normalizedQuantity, totalCost };
}

module.exports = {
  isAttackCardId,
  isPlanningSupportCardId,
  normalizeSupportCardIds,
  hasCard,
  addCardToPlayer,
  removeOneCardFromPlayer,
  refundConsumedCards,
  buildConsumedCardIds,
  canPurchaseCard,
};
