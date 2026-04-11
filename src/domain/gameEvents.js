function createInviteCode(length = 6) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";

  for (let index = 0; index < length; index += 1) {
    const randomIndex = Math.floor(Math.random() * alphabet.length);
    code += alphabet[randomIndex];
  }

  return code;
}

function inferCategory(type) {
  if (!type) return "system";
  if (type.startsWith("GAME_") || type.startsWith("ROOM_")) return "lobby";
  if (type.startsWith("PLAYER_") || type.endsWith("DISCONNECTED")) {
    return "player";
  }
  if (type.startsWith("ALLIANCE_")) return "alliance";
  if (
    type.includes("TRANSFER") ||
    type.includes("SHOP") ||
    type.includes("CARD")
  ) {
    return "round";
  }
  if (type.startsWith("ROUND_")) return "round";
  if (type.startsWith("ATTACK_") || type.startsWith("MONSTER_")) {
    return "combat";
  }
  return "system";
}

function getActor(game, byUserId, fallbackName = null) {
  if (!byUserId) return null;

  const player = Array.isArray(game?.players)
    ? game.players.find((item) => item.userId === byUserId)
    : null;

  return {
    userId: byUserId,
    name: player?.name || fallbackName || null,
  };
}

function appendGameEvent(game, options) {
  const {
    type,
    byUserId = null,
    fallbackActorName = null,
    payload = {},
    summary = type,
    visibility = "public",
    category = inferCategory(type),
    logType = type,
    includeInPublicLog = visibility === "public",
  } = options;

  const nextSequence = (game.eventSequence || 0) + 1;
  game.eventSequence = nextSequence;

  const event = {
    gameId: game._id,
    sequence: nextSequence,
    type,
    category,
    visibility,
    summary,
    byUserId,
    actor: getActor(game, byUserId, fallbackActorName),
    phase: game.phase || null,
    roundNumber: Number.isInteger(game.roundNumber) ? game.roundNumber : null,
    payload,
  };

  if (includeInPublicLog) {
    game.publicLog.push({
      type: logType,
      message: summary,
      sequence: nextSequence,
      at: Date.now(),
    });
  }

  return event;
}

function mapEventForClient(event) {
  const payload = event?.payload || {};

  return {
    sequence: event?.sequence ?? null,
    type: event?.type || null,
    category: event?.category || inferCategory(event?.type),
    visibility: event?.visibility || "public",
    summary: event?.summary || event?.type || "",
    actor:
      event?.actor ||
      (event?.byUserId
        ? {
            userId: event.byUserId,
            name: null,
          }
        : null),
    phase: event?.phase || null,
    roundNumber:
      typeof event?.roundNumber === "number" ? event.roundNumber : null,
    createdAt: event?.createdAt || null,
    data: payload,
  };
}

module.exports = {
  appendGameEvent,
  createInviteCode,
  inferCategory,
  mapEventForClient,
};
