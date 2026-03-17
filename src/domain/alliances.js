/**
 * Alliance and partnership management for cooperative teams
 */

function createAllianceId() {
  return `alliance_${Math.random().toString(16).slice(2)}`;
}

function validateAlliances(game) {
  const playerIds = new Set(game.players.map((p) => p.userId));
  const seen = new Set();

  if (!Array.isArray(game.pairs) || game.pairs.length === 0) {
    return { ok: false, error: "No alliances created" };
  }

  for (const pair of game.pairs) {
    if (
      !Array.isArray(pair.members) ||
      pair.members.length < 2 ||
      pair.members.length > 3
    ) {
      return {
        ok: false,
        error: `Alliance ${pair.pairId} must have 2 to 3 members`,
      };
    }

    for (const userId of pair.members) {
      if (!playerIds.has(userId)) {
        return { ok: false, error: `Alliance member ${userId} is not in game` };
      }
      if (seen.has(userId)) {
        return {
          ok: false,
          error: `Player ${userId} belongs to more than one alliance`,
        };
      }
      seen.add(userId);
    }
  }

  const missing = game.players
    .filter((p) => !seen.has(p.userId))
    .map((p) => p.userId);
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Players without alliance: ${missing.join(", ")}`,
    };
  }

  return { ok: true };
}

function getAllianceByUserId(game, userId) {
  if (!Array.isArray(game.pairs)) return null;
  return game.pairs.find((pair) => pair.members.includes(userId)) || null;
}

function autoCreateAlliances(game) {
  const { shuffle } = require("./gameHelpers");

  const sizes = buildAllianceSizes(game.players.length);
  if (!sizes) {
    return {
      ok: false,
      error: "Cannot build valid 2-3 alliances for current players",
    };
  }

  const ids = shuffle(game.players.map((p) => p.userId));
  const playerById = new Map(game.players.map((p) => [p.userId, p]));

  game.pairs = [];
  for (const p of game.players) p.pairId = null;

  let cursor = 0;
  for (const size of sizes) {
    const members = ids.slice(cursor, cursor + size);
    cursor += size;

    const pairId = createAllianceId();
    game.pairs.push({ pairId, members });
    for (const memberId of members) {
      const player = playerById.get(memberId);
      if (player) player.pairId = pairId;
    }
  }

  return { ok: true };
}

function buildAllianceSizes(totalPlayers) {
  for (
    let groupsOfThree = Math.floor(totalPlayers / 3);
    groupsOfThree >= 0;
    groupsOfThree--
  ) {
    const rem = totalPlayers - groupsOfThree * 3;
    if (rem % 2 !== 0) continue;
    const groupsOfTwo = rem / 2;
    const sizes = [
      ...Array.from({ length: groupsOfThree }, () => 3),
      ...Array.from({ length: groupsOfTwo }, () => 2),
    ];
    if (sizes.length > 0) return sizes;
  }
  return null;
}

module.exports = {
  createAllianceId,
  validateAlliances,
  getAllianceByUserId,
  autoCreateAlliances,
  buildAllianceSizes,
};
