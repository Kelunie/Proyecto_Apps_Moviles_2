/**
 * General game helpers and utilities
 */

function shuffle(array) {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function isVersionConflictError(err) {
  const msg = typeof err?.message === "string" ? err.message : "";
  return (
    err?.name === "VersionError" ||
    msg.includes("No matching document found for id")
  );
}

function allPlayersReadyForTransfer(game) {
  const ready = new Set(game.transferReadyUserIds || []);
  return game.players.every((p) => ready.has(p.userId));
}

function allPlayersReadyForShop(game) {
  const ready = new Set(game.shopReadyUserIds || []);
  return game.players.every((p) => ready.has(p.userId));
}

module.exports = {
  shuffle,
  isVersionConflictError,
  allPlayersReadyForShop,
  allPlayersReadyForTransfer,
};
