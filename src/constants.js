/**
 * Game constants and configuration
 */

const {
  getWeapon,
  getWeaponIdsByPhase,
  getWeaponIdsByType,
} = require("./domain/weapons");

const MIN_PLAYERS = 5;
const MAX_PLAYERS = 10;
const INITIAL_VICTORY_POINTS = 7;

const ATTACK_CARD_IDS = new Set(getWeaponIdsByType("attack"));

const PLANNING_SUPPORT_CARD_IDS = new Set(getWeaponIdsByPhase("planning"));
const SCANNER_CARD_ID = getWeapon("scanner")?.id || "scanner";

module.exports = {
  MIN_PLAYERS,
  MAX_PLAYERS,
  INITIAL_VICTORY_POINTS,
  ATTACK_CARD_IDS,
  PLANNING_SUPPORT_CARD_IDS,
  SCANNER_CARD_ID,
};
