require("dotenv").config();

const path = require("path");
const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const { connectMongo } = require("./mongo");
const Game = require("./models/Game");
const GameEvent = require("./models/GameEvent");

const { sanitizeGameForClient } = require("./domain/sanitize");
const { computeTurnOrder, createMonsters } = require("./domain/gameEngine");
const {
  clampHp,
  getMonster,
  isMonsterOnBattlefield,
  replaceDeadMonster,
  transferPlansFromDeadToNext,
  allReserveAndBattlefieldCleared,
  chooseBotTarget,
  moveUserInTurnOrder,
} = require("./domain/monsters");
const { weaponToDamageAndTargets } = require("./domain/combat");
const {
  distributeMonsterRewards,
  createKillAnnouncement,
  createKillLogMessage,
} = require("./domain/rewards");
const {
  MIN_PLAYERS,
  MAX_PLAYERS,
  INITIAL_VICTORY_POINTS,
  ATTACK_CARD_IDS,
  PLANNING_SUPPORT_CARD_IDS,
  SCANNER_CARD_ID,
} = require("./constants");
const {
  validateAlliances,
  getAllianceByUserId,
  autoCreateAlliances,
} = require("./domain/alliances");
const {
  isBotUserId,
  addBotsUntilTarget,
  markBotsReadyForTransfer,
  runBotShopping,
  runBotPlanningUntilHumanOrDone,
} = require("./domain/bots");
const {
  isAttackCardId,
  isPlanningSupportCardId,
  normalizeSupportCardIds,
  hasCard,
  addCardToPlayer,
  removeOneCardFromPlayer,
  refundConsumedCards,
  buildConsumedCardIds,
  canPurchaseCard,
} = require("./domain/cards");
const {
  shuffle,
  isVersionConflictError,
  allPlayersReadyForShop,
  allPlayersReadyForTransfer,
} = require("./domain/gameHelpers");
const { WEAPONS, getWeapon } = require("./domain/weapons");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));
app.use(
  "/monsters",
  express.static(path.join(__dirname, "..", "public", "monsters")),
);
app.use(
  "/monstruos",
  express.static(path.join(__dirname, "..", "public", "monsters")),
);

app.get("/", (req, res) => {
  res.json({ ok: true, name: "Halloween Monsters Server" });
});

app.get("/cards/catalog", (req, res) => {
  res.json({
    ok: true,
    cards: Object.values(WEAPONS),
  });
});

// Debug: estado completo (incluye plannedAttacks, úsalo solo para debug)
app.get("/games/:id", async (req, res) => {
  const game = await Game.findById(req.params.id).lean();
  if (!game) return res.status(404).json({ error: "Game not found" });
  res.json(game);
});

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});

async function emitGameState(gameId) {
  const game = await Game.findById(gameId).lean();
  if (!game) return;
  const sockets = await io.in(gameId).fetchSockets();

  for (const socket of sockets) {
    const viewerUserId = socket.data?.userId || null;
    socket.emit("game:state", sanitizeGameForClient(game, viewerUserId));
  }
}

async function pushPublicLog(gameId, entry) {
  await Game.updateOne(
    { _id: gameId },
    { $push: { publicLog: entry }, $inc: { version: 1 } },
  );
}

io.on("connection", (socket) => {
  console.log("🟢 Conectado:", socket.id);

  socket.on("game:create", async ({ hostUserId, hostName }, cb) => {
    try {
      if (!hostUserId || !hostName) {
        return cb?.({
          ok: false,
          error: "hostUserId and hostName are required",
        });
      }

      const game = await Game.create({
        status: "lobby",
        phase: "lobby",
        players: [
          {
            userId: hostUserId,
            name: hostName,
            victoryPoints: INITIAL_VICTORY_POINTS,
            pieces: 0,
            isBot: false,
          },
        ],
      });

      await GameEvent.create({
        gameId: game._id,
        type: "GAME_CREATED",
        byUserId: hostUserId,
        payload: { hostName },
      });

      const gameId = String(game._id);
      socket.data.userId = hostUserId;
      socket.data.gameId = gameId;
      socket.join(gameId);

      await emitGameState(gameId);
      cb?.({ ok: true, gameId });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on("game:join", async ({ gameId, userId, name }, cb) => {
    try {
      if (!gameId || !userId || !name) {
        return cb?.({ ok: false, error: "gameId, userId, name are required" });
      }

      const game = await Game.findById(gameId);
      if (!game) return cb?.({ ok: false, error: "Game not found" });
      if (game.status !== "lobby")
        return cb?.({ ok: false, error: "Game already started" });
      if (game.players.length >= 10)
        return cb?.({ ok: false, error: "Game full (max 10)" });

      const exists = game.players.some((p) => p.userId === userId);
      if (!exists) {
        game.players.push({
          userId,
          name,
          victoryPoints: INITIAL_VICTORY_POINTS,
          pieces: 0,
          isBot: false,
          pairId: null,
        });
        await game.save();

        await GameEvent.create({
          gameId: game._id,
          type: "PLAYER_JOINED",
          byUserId: userId,
          payload: { name },
        });

        await pushPublicLog(game._id, {
          type: "JOIN",
          message: `${name} joined the game.`,
          at: Date.now(),
        });
      }

      socket.join(gameId);
      socket.data.userId = userId;
      socket.data.gameId = gameId;
      await emitGameState(gameId);
      cb?.({ ok: true });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on(
    "game:start",
    async (
      { gameId, targetPlayers = MIN_PLAYERS, autoAlliances = true },
      cb,
    ) => {
      try {
        if (!gameId) return cb?.({ ok: false, error: "gameId is required" });

        const game = await Game.findById(gameId);
        if (!game) return cb?.({ ok: false, error: "Game not found" });

        const parsedTargetPlayers = Number(targetPlayers);
        const shouldAutoAlliances =
          autoAlliances === false || autoAlliances === "false" ? false : true;
        if (!Number.isInteger(parsedTargetPlayers)) {
          return cb?.({ ok: false, error: "targetPlayers must be an integer" });
        }

        const minTarget = Math.max(MIN_PLAYERS, game.players.length);
        if (parsedTargetPlayers < minTarget) {
          return cb?.({
            ok: false,
            error: `targetPlayers must be between ${minTarget} and ${MAX_PLAYERS}`,
          });
        }
        if (parsedTargetPlayers > MAX_PLAYERS) {
          return cb?.({
            ok: false,
            error: `targetPlayers must be between ${minTarget} and ${MAX_PLAYERS}`,
          });
        }
        if (game.status !== "lobby")
          return cb?.({ ok: false, error: "Game already started" });

        addBotsUntilTarget(game, parsedTargetPlayers);

        game.status = "active";
        game.roundNumber = 1;
        game.plannedAttacks = [];
        game.shopReadyUserIds = [];
        game.pendingTransfers = [];
        game.transferReadyUserIds = [];
        game.turnOrder = [];
        game.turn.index = 0;
        game.turn.activeUserId = null;

        game.pairs = [];
        for (const p of game.players) p.pairId = null;

        game.battlefield = [];
        game.reserve = [];
        game.monstersById = new Map();

        if (shouldAutoAlliances) {
          const built = autoCreateAlliances(game);
          if (!built.ok) return cb?.({ ok: false, error: built.error });

          const monsterSetup = createMonsters();
          game.battlefield = monsterSetup.battlefield;
          game.reserve = monsterSetup.reserve;

          // Properly assign monsters to the Mongoose Map
          for (const [mId, monster] of Object.entries(
            monsterSetup.monstersById,
          )) {
            game.monstersById.set(mId, monster);
          }

          game.turnOrder = computeTurnOrder(game.players, { roundNumber: 1 });
          game.turn.index = 0;
          game.turn.activeUserId = null;
          game.phase = "card_shop";
          runBotShopping(game);

          game.publicLog.push({
            type: "START",
            message: `Game started with ${game.players.length} players (${game.players.filter((p) => p.isBot).length} bots). Round 1 card shop started.`,
            at: Date.now(),
          });
        } else {
          game.phase = "pairing";
          game.publicLog.push({
            type: "START",
            message: `Alliance phase started with ${game.players.length} players (${game.players.filter((p) => p.isBot).length} bots).`,
            at: Date.now(),
          });
        }

        await game.save();

        await GameEvent.create({
          gameId: game._id,
          type: "GAME_STARTED",
          byUserId: null,
          payload: {
            players: game.players.map((p) => ({
              userId: p.userId,
              name: p.name,
              isBot: p.isBot,
            })),
            phase: game.phase,
            targetPlayers: parsedTargetPlayers,
            autoAlliances: shouldAutoAlliances,
          },
        });

        await emitGameState(gameId);
        cb?.({
          ok: true,
          phase: game.phase,
          players: game.players.length,
          bots: game.players.filter((p) => p.isBot).length,
          autoAlliances: shouldAutoAlliances,
        });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    },
  );

  socket.on("alliance:create", async ({ gameId, userId, members }, cb) => {
    try {
      if (!gameId || !userId) {
        return cb?.({ ok: false, error: "gameId and userId are required" });
      }

      const game = await Game.findById(gameId);
      if (!game) return cb?.({ ok: false, error: "Game not found" });
      if (game.status !== "active")
        return cb?.({ ok: false, error: "Game not active" });
      if (game.phase !== "pairing")
        return cb?.({
          ok: false,
          error: "Alliances can only be created in pairing phase",
        });

      const providedMembers = Array.isArray(members) ? members : [];
      const uniqueMembers = [...new Set([userId, ...providedMembers])];

      if (uniqueMembers.length < 2 || uniqueMembers.length > 3) {
        return cb?.({ ok: false, error: "Alliance must have 2 to 3 members" });
      }

      const playerById = new Map(game.players.map((p) => [p.userId, p]));
      for (const memberId of uniqueMembers) {
        if (!playerById.has(memberId)) {
          return cb?.({ ok: false, error: `Player ${memberId} not in game` });
        }
      }

      for (const memberId of uniqueMembers) {
        const member = playerById.get(memberId);
        if (member.pairId) {
          return cb?.({
            ok: false,
            error: `Player ${memberId} already belongs to alliance ${member.pairId}`,
          });
        }
      }

      const pairId = createAllianceId();
      game.pairs.push({ pairId, members: uniqueMembers });
      for (const memberId of uniqueMembers) {
        const player = playerById.get(memberId);
        player.pairId = pairId;
      }

      game.publicLog.push({
        type: "ALLIANCE",
        message: `Alliance ${pairId} created with ${uniqueMembers.join(", ")}.`,
        at: Date.now(),
      });

      await game.save();

      await GameEvent.create({
        gameId: game._id,
        type: "ALLIANCE_CREATED",
        byUserId: userId,
        payload: { pairId, members: uniqueMembers },
      });

      await emitGameState(gameId);
      cb?.({ ok: true, pairId, members: uniqueMembers });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on("alliances:lock", async ({ gameId, userId }, cb) => {
    try {
      if (!gameId || !userId) {
        return cb?.({ ok: false, error: "gameId and userId are required" });
      }

      const game = await Game.findById(gameId);
      if (!game) return cb?.({ ok: false, error: "Game not found" });
      if (game.status !== "active")
        return cb?.({ ok: false, error: "Game not active" });
      if (game.phase !== "pairing")
        return cb?.({ ok: false, error: "Alliances already locked" });

      const requesterIsPlayer = game.players.some((p) => p.userId === userId);
      if (!requesterIsPlayer) {
        return cb?.({
          ok: false,
          error: "Only a player in game can lock alliances",
        });
      }

      const validation = validateAlliances(game);
      if (!validation.ok) {
        return cb?.({ ok: false, error: validation.error });
      }

      const monsterSetup = createMonsters();
      game.battlefield = monsterSetup.battlefield;
      game.reserve = monsterSetup.reserve;
      game.monstersById = new Map();
      for (const [mId, monster] of Object.entries(monsterSetup.monstersById)) {
        game.monstersById.set(mId, monster);
      }

      const order = computeTurnOrder(game.players, { roundNumber: 1 });
      game.turnOrder = order;
      game.turn.index = 0;
      game.turn.activeUserId = null;

      game.phase = "card_shop";
      game.shopReadyUserIds = [];
      game.pendingTransfers = [];
      game.transferReadyUserIds = [];
      runBotShopping(game);
      game.publicLog.push({
        type: "ROUND",
        message: "Round 1 card shop started.",
        at: Date.now(),
      });

      await game.save();

      await GameEvent.create({
        gameId: game._id,
        type: "ALLIANCES_LOCKED",
        byUserId: userId,
        payload: {
          alliances: game.pairs,
          roundNumber: game.roundNumber,
          phase: game.phase,
          battlefield: game.battlefield,
          reserve: game.reserve,
        },
      });

      await emitGameState(gameId);
      cb?.({ ok: true, phase: game.phase, roundNumber: game.roundNumber });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on(
    "shop:buy-card",
    async ({ gameId, userId, cardId, quantity = 1 }, cb) => {
      try {
        if (!gameId || !userId || !cardId) {
          return cb?.({
            ok: false,
            error: "gameId, userId and cardId are required",
          });
        }

        const game = await Game.findById(gameId);
        if (!game) return cb?.({ ok: false, error: "Game not found" });
        if (game.status !== "active") {
          return cb?.({ ok: false, error: "Game not active" });
        }
        if (game.phase !== "card_shop") {
          return cb?.({ ok: false, error: "Not in card_shop phase" });
        }

        const player = game.players.find((p) => p.userId === userId);
        if (!player) return cb?.({ ok: false, error: "Player not in game" });

        const purchase = canPurchaseCard(player, cardId, quantity);
        if (!purchase.ok) {
          return cb?.({ ok: false, error: purchase.error });
        }

        player.victoryPoints -= purchase.totalCost;
        for (let i = 0; i < purchase.quantity; i++) {
          addCardToPlayer(player, purchase.card.id);
        }

        game.shopReadyUserIds = (game.shopReadyUserIds || []).filter(
          (id) => id !== userId,
        );

        await game.save();

        await GameEvent.create({
          gameId: game._id,
          type: "CARD_PURCHASED",
          byUserId: userId,
          payload: {
            cardId,
            quantity: purchase.quantity,
            costPerCard: purchase.card.cost || 0,
            totalCost: purchase.totalCost,
            roundNumber: game.roundNumber,
          },
        });

        await emitGameState(gameId);
        return cb?.({
          ok: true,
          cardId,
          quantity: purchase.quantity,
          remainingVictoryPoints: player.victoryPoints,
        });
      } catch (err) {
        return cb?.({ ok: false, error: err.message });
      }
    },
  );

  socket.on(
    "alliance:transfer-vp",
    async ({ gameId, fromUserId, toUserId, amount }, cb) => {
      try {
        if (!gameId || !fromUserId || !toUserId) {
          return cb?.({
            ok: false,
            error: "gameId, fromUserId and toUserId are required",
          });
        }

        const transferAmount = Number(amount);
        if (!Number.isInteger(transferAmount) || transferAmount <= 0) {
          return cb?.({
            ok: false,
            error: "amount must be a positive integer",
          });
        }

        const game = await Game.findById(gameId);
        if (!game) return cb?.({ ok: false, error: "Game not found" });
        if (game.status !== "active")
          return cb?.({ ok: false, error: "Game not active" });
        if (game.phase !== "vp_transfer") {
          return cb?.({ ok: false, error: "Not in vp_transfer phase" });
        }

        const fromPlayer = game.players.find((p) => p.userId === fromUserId);
        const toPlayer = game.players.find((p) => p.userId === toUserId);
        if (!fromPlayer || !toPlayer) {
          return cb?.({ ok: false, error: "Players not found in game" });
        }
        if (fromUserId === toUserId) {
          return cb?.({ ok: false, error: "Cannot transfer VP to self" });
        }

        const fromAlliance = getAllianceByUserId(game, fromUserId);
        const toAlliance = getAllianceByUserId(game, toUserId);
        if (
          !fromAlliance ||
          !toAlliance ||
          fromAlliance.pairId !== toAlliance.pairId
        ) {
          return cb?.({
            ok: false,
            error: "VP transfer is only allowed between allies",
          });
        }

        if (fromPlayer.victoryPoints - transferAmount < 1) {
          return cb?.({
            ok: false,
            error: "Transfer would leave sender with less than 1 VP",
          });
        }

        fromPlayer.victoryPoints -= transferAmount;
        toPlayer.victoryPoints += transferAmount;

        game.pendingTransfers.push({
          fromUserId,
          toUserId,
          amount: transferAmount,
          roundNumber: game.roundNumber,
          createdAt: Date.now(),
        });

        // Si un jugador modifica VP, debe volver a confirmar readiness.
        game.transferReadyUserIds = (game.transferReadyUserIds || []).filter(
          (id) => id !== fromUserId && id !== toUserId,
        );

        await game.save();

        await GameEvent.create({
          gameId: game._id,
          type: "VP_TRANSFERRED",
          byUserId: fromUserId,
          payload: {
            fromUserId,
            toUserId,
            amount: transferAmount,
            roundNumber: game.roundNumber,
          },
        });

        await emitGameState(gameId);
        cb?.({ ok: true });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    },
  );

  socket.on(
    "alliance:transfer-card",
    async ({ gameId, fromUserId, toUserId, cardId }, cb) => {
      try {
        if (!gameId || !fromUserId || !toUserId || !cardId) {
          return cb?.({
            ok: false,
            error: "gameId, fromUserId, toUserId and cardId are required",
          });
        }

        const game = await Game.findById(gameId);
        if (!game) return cb?.({ ok: false, error: "Game not found" });
        if (game.status !== "active") {
          return cb?.({ ok: false, error: "Game not active" });
        }
        if (game.phase !== "vp_transfer") {
          return cb?.({
            ok: false,
            error: "Card transfer only allowed in vp_transfer phase",
          });
        }

        const fromPlayer = game.players.find((p) => p.userId === fromUserId);
        const toPlayer = game.players.find((p) => p.userId === toUserId);
        if (!fromPlayer || !toPlayer) {
          return cb?.({ ok: false, error: "Players not found in game" });
        }
        if (fromUserId === toUserId) {
          return cb?.({ ok: false, error: "Cannot transfer a card to self" });
        }

        const fromAlliance = getAllianceByUserId(game, fromUserId);
        const toAlliance = getAllianceByUserId(game, toUserId);
        if (
          !fromAlliance ||
          !toAlliance ||
          fromAlliance.pairId !== toAlliance.pairId
        ) {
          return cb?.({
            ok: false,
            error: "Card transfer is only allowed between allies",
          });
        }

        if (!removeOneCardFromPlayer(fromPlayer, cardId)) {
          return cb?.({
            ok: false,
            error: `Player ${fromUserId} does not have card ${cardId}`,
          });
        }

        addCardToPlayer(toPlayer, cardId);
        game.transferReadyUserIds = (game.transferReadyUserIds || []).filter(
          (id) => id !== fromUserId && id !== toUserId,
        );

        await game.save();

        await GameEvent.create({
          gameId: game._id,
          type: "CARD_TRANSFERRED",
          byUserId: fromUserId,
          payload: {
            fromUserId,
            toUserId,
            cardId,
            roundNumber: game.roundNumber,
          },
        });

        await emitGameState(gameId);
        return cb?.({ ok: true, cardId });
      } catch (err) {
        return cb?.({ ok: false, error: err.message });
      }
    },
  );

  socket.on("scanner:use", async ({ gameId, userId }, cb) => {
    try {
      if (!gameId || !userId) {
        return cb?.({ ok: false, error: "gameId and userId are required" });
      }

      const game = await Game.findById(gameId);
      if (!game) return cb?.({ ok: false, error: "Game not found" });
      if (game.status !== "active")
        return cb?.({ ok: false, error: "Game not active" });
      if (game.phase !== "vp_transfer") {
        return cb?.({
          ok: false,
          error: "Scanner can only be used during vp_transfer phase",
        });
      }

      const player = game.players.find((p) => p.userId === userId);
      if (!player) return cb?.({ ok: false, error: "Player not in game" });
      if (!removeOneCardFromPlayer(player, SCANNER_CARD_ID)) {
        return cb?.({
          ok: false,
          error: "Player does not have a scanner card",
        });
      }

      const visibleMonsters = (game.battlefield || [])
        .map((monsterId, slotIndex) => {
          const monster = getMonster(game, monsterId);
          if (!monster) return null;
          return {
            slotIndex,
            monsterId: monster.monsterId,
            name: monster.name,
            hp: monster.hp,
            maxHp: monster.maxHp,
          };
        })
        .filter(Boolean);

      await GameEvent.create({
        gameId: game._id,
        type: "SCANNER_USED",
        byUserId: userId,
        payload: { roundNumber: game.roundNumber },
      });

      await game.save();
      await emitGameState(gameId);

      return cb?.({ ok: true, monsters: visibleMonsters });
    } catch (err) {
      return cb?.({ ok: false, error: err.message });
    }
  });

  socket.on("round:ready", async ({ gameId, userId }, cb) => {
    if (!gameId || !userId) {
      return cb?.({ ok: false, error: "gameId and userId are required" });
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const game = await Game.findById(gameId);
        if (!game) return cb?.({ ok: false, error: "Game not found" });
        if (game.status !== "active")
          return cb?.({ ok: false, error: "Game not active" });
        if (game.phase === "card_shop") {
          const player = game.players.find((p) => p.userId === userId);
          if (!player) return cb?.({ ok: false, error: "Player not in game" });

          if (!game.shopReadyUserIds.includes(userId)) {
            game.shopReadyUserIds.push(userId);
          }

          runBotShopping(game);

          if (!allPlayersReadyForShop(game)) {
            await game.save();
            await emitGameState(gameId);
            return cb?.({
              ok: true,
              waitingForOthers: true,
              phase: game.phase,
            });
          }

          game.shopReadyUserIds = [];
          game.pendingTransfers = [];
          game.transferReadyUserIds = [];
          game.phase = "vp_transfer";
          markBotsReadyForTransfer(game);

          game.publicLog.push({
            type: "ROUND",
            message: `Round ${game.roundNumber} transfer phase started.`,
            at: Date.now(),
          });

          await game.save();

          await GameEvent.create({
            gameId: game._id,
            type: "CARD_SHOP_COMPLETED",
            byUserId: userId,
            payload: { roundNumber: game.roundNumber, phase: game.phase },
          });

          await emitGameState(gameId);
          return cb?.({ ok: true, waitingForOthers: false, phase: game.phase });
        }
        if (game.phase !== "vp_transfer") {
          return cb?.({ ok: false, error: "Not in vp_transfer phase" });
        }

        const player = game.players.find((p) => p.userId === userId);
        if (!player) return cb?.({ ok: false, error: "Player not in game" });

        if (player.victoryPoints < 1) {
          return cb?.({ ok: false, error: "Player must have at least 1 VP" });
        }

        if (!game.transferReadyUserIds.includes(userId)) {
          game.transferReadyUserIds.push(userId);
        }

        markBotsReadyForTransfer(game);

        if (!allPlayersReadyForTransfer(game)) {
          await game.save();
          await emitGameState(gameId);
          return cb?.({ ok: true, waitingForOthers: true });
        }

        // Todos listos: empieza planning y se fija orden de ataque por VP.
        const previousOrder = Array.isArray(game.turnOrder)
          ? [...game.turnOrder]
          : [];
        const newOrder = computeTurnOrder(game.players, {
          previousOrder,
          roundNumber: game.roundNumber,
        });

        game.turnOrder = newOrder;
        game.turn.index = 0;
        game.turn.activeUserId = newOrder[0] || null;
        game.transferReadyUserIds = [];
        game.pendingTransfers = [];
        game.phase = "planning";

        await runBotPlanningUntilHumanOrDone(game);

        game.publicLog.push({
          type: "ROUND",
          message: `Round ${game.roundNumber} planning started.`,
          at: Date.now(),
        });

        await game.save();

        await GameEvent.create({
          gameId: game._id,
          type: "ROUND_STARTED",
          byUserId: null,
          payload: {
            roundNumber: game.roundNumber,
            turnOrder: newOrder,
            startedByReadyUserId: userId,
          },
        });

        await emitGameState(gameId);
        return cb?.({
          ok: true,
          waitingForOthers: false,
          phase: game.phase,
          playersRemainingThisRound: game.turnOrder.length,
        });
      } catch (err) {
        if (isVersionConflictError(err) && attempt < 2) continue;
        return cb?.({ ok: false, error: err.message });
      }
    }

    return cb?.({ ok: false, error: "Could not mark ready after retries" });
  });

  // ==========================
  // NUEVO: attack:plan (planning)
  // ==========================
  socket.on(
    "attack:plan",
    async (
      {
        gameId,
        userId,
        weaponId,
        supportCardIds,
        desiredAttackPosition,
        targets,
      },
      cb,
    ) => {
      try {
        if (!gameId || !userId || !weaponId) {
          return cb?.({
            ok: false,
            error: "gameId, userId, weaponId are required",
          });
        }

        const game = await Game.findById(gameId);
        if (!game) return cb?.({ ok: false, error: "Game not found" });
        if (game.status !== "active")
          return cb?.({ ok: false, error: "Game not active" });
        if (game.phase !== "planning")
          return cb?.({ ok: false, error: "Not in planning phase" });

        const player = game.players.find((p) => p.userId === userId);
        if (!player) return cb?.({ ok: false, error: "Player not in game" });

        if (!isAttackCardId(weaponId)) {
          return cb?.({
            ok: false,
            error: "You must choose exactly one attack card for the turn",
          });
        }

        const normalizedSupportCardIds =
          normalizeSupportCardIds(supportCardIds);

        const idx = game.plannedAttacks.findIndex((a) => a.userId === userId);
        const previousPlan = idx === -1 ? null : game.plannedAttacks[idx];
        const originalCards = Array.isArray(player.cards)
          ? [...player.cards]
          : [];
        if (previousPlan) {
          refundConsumedCards(player, previousPlan);
        }

        for (const supportCardId of normalizedSupportCardIds) {
          if (isAttackCardId(supportCardId)) {
            player.cards = originalCards;
            return cb?.({
              ok: false,
              error:
                "You cannot use dagger and a special attack card in the same turn",
            });
          }

          if (!isPlanningSupportCardId(supportCardId)) {
            player.cards = originalCards;
            return cb?.({
              ok: false,
              error: `Unsupported support card in planning: ${supportCardId}`,
            });
          }
        }

        const wantsChangeOrder =
          normalizedSupportCardIds.includes("change_order");
        if (wantsChangeOrder && !Number.isInteger(desiredAttackPosition)) {
          player.cards = originalCards;
          return cb?.({
            ok: false,
            error: "change_order requires desiredAttackPosition",
          });
        }
        if (!wantsChangeOrder && desiredAttackPosition != null) {
          player.cards = originalCards;
          return cb?.({
            ok: false,
            error: "desiredAttackPosition only applies with change_order",
          });
        }
        if (
          Number.isInteger(desiredAttackPosition) &&
          (desiredAttackPosition < 0 ||
            desiredAttackPosition >= game.turnOrder.length)
        ) {
          player.cards = originalCards;
          return cb?.({
            ok: false,
            error: `desiredAttackPosition must be between 0 and ${game.turnOrder.length - 1}`,
          });
        }

        if (game.turn?.activeUserId && game.turn.activeUserId !== userId) {
          player.cards = originalCards;
          return cb?.({
            ok: false,
            error: `It's not your turn. Active player: ${game.turn.activeUserId}`,
          });
        }

        const specialAttackRequiresCard = weaponId !== "dagger";
        if (specialAttackRequiresCard && !hasCard(player, weaponId)) {
          player.cards = originalCards;
          return cb?.({
            ok: false,
            error: `Player does not have attack card ${weaponId}`,
          });
        }

        for (const supportCardId of normalizedSupportCardIds) {
          if (!hasCard(player, supportCardId)) {
            player.cards = originalCards;
            return cb?.({
              ok: false,
              error: `Player does not have support card ${supportCardId}`,
            });
          }
        }

        // Validar targets
        const t = Array.isArray(targets) ? targets : [];
        if (t.length < 1) {
          player.cards = originalCards;
          return cb?.({ ok: false, error: "At least one target is required" });
        }

        // Validar que el target esté en battlefield (campo de batalla)
        for (const monsterId of t) {
          if (!isMonsterOnBattlefield(game, monsterId)) {
            player.cards = originalCards;
            return cb?.({
              ok: false,
              error: `Monster ${monsterId} not in battlefield`,
            });
          }
          const m = getMonster(game, monsterId);
          if (!m) {
            player.cards = originalCards;
            return cb?.({ ok: false, error: `Monster ${monsterId} not found` });
          }
          if (m.hp <= 0) {
            player.cards = originalCards;
            return cb?.({
              ok: false,
              error: `Monster ${monsterId} already dead`,
            });
          }
        }

        // Reglas de armas por targets
        if (weaponId === "double_swords" && t.length > 2) {
          player.cards = originalCards;
          return cb?.({
            ok: false,
            error: "double_swords can target max 2 monsters",
          });
        }
        if (weaponId !== "double_swords" && t.length > 1) {
          player.cards = originalCards;
          return cb?.({
            ok: false,
            error: "This weapon can target only 1 monster",
          });
        }

        const consumedCardIds = buildConsumedCardIds(
          weaponId,
          normalizedSupportCardIds,
        );
        for (const cardId of consumedCardIds) {
          if (!removeOneCardFromPlayer(player, cardId)) {
            player.cards = originalCards;
            return cb?.({
              ok: false,
              error: `Player does not have card ${cardId}`,
            });
          }
        }

        // Solo 1 plan por jugador por ronda (si re-planifica, reemplaza)
        const plan = {
          userId,
          weaponId,
          supportCardIds: normalizedSupportCardIds,
          consumedCardIds,
          desiredAttackPosition: wantsChangeOrder
            ? desiredAttackPosition
            : null,
          targets: t,
          createdAt: Date.now(),
        };

        if (idx === -1) game.plannedAttacks.push(plan);
        else game.plannedAttacks[idx] = plan;

        if (wantsChangeOrder) {
          game.turnOrder = moveUserInTurnOrder(
            game.turnOrder,
            userId,
            desiredAttackPosition,
          );
        }

        // Avanza al siguiente jugador pendiente de planificar en esta ronda.
        const plannedSet = new Set(game.plannedAttacks.map((a) => a.userId));
        const nextPending = game.turnOrder.find((id) => !plannedSet.has(id));
        game.turn.activeUserId = nextPending || null;
        game.turn.index = nextPending
          ? game.turnOrder.findIndex((id) => id === nextPending)
          : game.turnOrder.length;

        await runBotPlanningUntilHumanOrDone(game);

        await game.save();

        await GameEvent.create({
          gameId: game._id,
          type: "ATTACK_PLANNED",
          byUserId: userId,
          payload: {
            weaponId,
            supportCardIds: normalizedSupportCardIds,
            desiredAttackPosition: wantsChangeOrder
              ? desiredAttackPosition
              : null,
            targets: t,
          },
        });

        // No emitimos detalles del plan; solo emitimos estado general
        await emitGameState(gameId);
        cb?.({ ok: true });
      } catch (err) {
        console.error(err);
        cb?.({ ok: false, error: err.message });
      }
    },
  );

  // ==========================
  // NUEVO: round:resolve (resolving)
  // ==========================
  socket.on("round:resolve", async ({ gameId }, cb) => {
    try {
      if (!gameId) return cb?.({ ok: false, error: "gameId is required" });

      const game = await Game.findById(gameId);
      if (!game) return cb?.({ ok: false, error: "Game not found" });
      if (game.status !== "active")
        return cb?.({ ok: false, error: "Game not active" });
      if (game.phase !== "planning")
        return cb?.({ ok: false, error: "Not in planning phase" });

      // Ataque obligatorio: deben existir planes para todos
      const resolvingRoundNumber = game.roundNumber;

      const plannedUserIds = new Set(game.plannedAttacks.map((a) => a.userId));
      const missing = game.players
        .filter((p) => !plannedUserIds.has(p.userId))
        .map((p) => p.userId);
      if (missing.length > 0) {
        return cb?.({
          ok: false,
          error: `Missing planned attacks for: ${missing.join(", ")}`,
        });
      }

      game.phase = "resolving";

      await GameEvent.create({
        gameId: game._id,
        type: "ROUND_RESOLVE_STARTED",
        byUserId: null,
        payload: { roundNumber: game.roundNumber },
      });

      // Resolver en secuencia según turnOrder
      const killedAnnouncements = [];

      for (const attackerId of game.turnOrder) {
        const plan = game.plannedAttacks.find((a) => a.userId === attackerId);
        if (!plan) continue; // debería no pasar

        const weaponPlan = weaponToDamageAndTargets(plan);
        if (!weaponPlan) continue;

        // Para cada target aplicar daño según arma
        const targets = plan.targets;
        for (let i = 0; i < targets.length; i++) {
          const monsterId = targets[i];

          // si ya no está en battlefield (murió y fue reemplazado), intentamos redirigir:
          // regla simple: si murió, atacas al monster que esté en el mismo slot ahora.
          if (!isMonsterOnBattlefield(game, monsterId)) {
            // intentar fallback: atacar al primer monster vivo del battlefield
            const fallback = (game.battlefield || []).find(
              (id) => (getMonster(game, id)?.hp || 0) > 0,
            );
            if (!fallback) continue;
            targets[i] = fallback;
          }

          const m = getMonster(game, targets[i]);
          if (!m || m.hp <= 0) continue;

          // Si está frozen por otro jugador (MVP): no recibe daño
          const isFrozen = (m.effects || []).some(
            (e) =>
              e.type === "frozen" &&
              e.turnsLeft > 0 &&
              e.byUserId !== attackerId,
          );
          if (isFrozen) continue;

          let dmg = 0;

          if (weaponPlan.mode === "split")
            dmg = weaponPlan.perTargetDamage[i] || 0;
          else dmg = weaponPlan.perTargetDamage[0] || 0;

          // dynamite programado (MVP): lo dejamos como efecto (no hace daño ahora)
          if (weaponPlan.mode === "scheduled_dynamite") {
            m.effects = Array.isArray(m.effects) ? m.effects : [];
            m.effects.push({
              type: "dynamite",
              byUserId: attackerId,
              value: weaponPlan.extra.pendingDamage,
              turnsLeft: 1,
            });
          } else {
            m.hp = clampHp(m.hp - dmg);

            // poison effect
            if (weaponPlan.mode === "direct_with_poison") {
              m.effects = Array.isArray(m.effects) ? m.effects : [];
              m.effects.push({
                type: "poison",
                byUserId: attackerId,
                value: weaponPlan.extra.poisonDamage,
                turnsLeft: 9999,
              });
            }

            // frozen effect
            if (weaponPlan.mode === "direct_with_frozen") {
              m.effects = Array.isArray(m.effects) ? m.effects : [];
              m.effects.push({
                type: "frozen",
                byUserId: attackerId,
                value: 0,
                turnsLeft: weaponPlan.extra.frozenTurns,
              });
            }
          }

          // Si murió: anunciar killer, dar VP + reward, reemplazar battlefield
          if (m.hp <= 0) {
            const killer = game.players.find((p) => p.userId === attackerId);
            if (killer) {
              // Distribute all rewards (VP, cards, pieces)
              distributeMonsterRewards(killer, m);

              // Create kill announcements
              killedAnnouncements.push(createKillAnnouncement(killer, m));

              // Add to public log
              game.publicLog.push(createKillLogMessage(killer, m));
            }

            // reemplazar en battlefield con el siguiente de reserva
            const replacement = replaceDeadMonster(game, m.monsterId);
            transferPlansFromDeadToNext(
              game,
              m.monsterId,
              replacement?.replacementMonsterId || null,
            );
          }
        }
      }

      // Aplicar efectos al final de la ronda (poison + dynamite)
      // Simplificación: poison baja 1 a todos los monstruos en battlefield (si tiene poison)
      for (const monsterId of game.battlefield || []) {
        const m = getMonster(game, monsterId);
        if (!m || m.hp <= 0) continue;

        const effects = Array.isArray(m.effects) ? m.effects : [];
        for (const e of effects) {
          if (e.type === "poison" && e.turnsLeft > 0) {
            m.hp = clampHp(m.hp - (e.value || 0));
          }
          if (e.type === "dynamite" && e.turnsLeft > 0) {
            // MVP: explota al final de la ronda (lo afinamos luego)
            m.hp = clampHp(m.hp - (e.value || 0));
            e.turnsLeft = 0;
          }
        }

        // limpiar frozen (turnsLeft--)
        for (const e of effects) {
          if (e.type === "frozen" && e.turnsLeft > 0) e.turnsLeft -= 1;
        }

        // limpiar efectos expirados
        m.effects = effects.filter(
          (e) => (e.turnsLeft || 0) > 0 || e.type === "poison",
        );
      }

      // Si se acabaron monstruos -> finished
      if (allReserveAndBattlefieldCleared(game)) {
        game.status = "finished";
        game.phase = "finished";
        game.publicLog.push({
          type: "END",
          message: "All monsters have been defeated. Game finished.",
          at: Date.now(),
        });
      } else {
        const previousOrder = [...game.turnOrder];

        game.roundNumber += 1;
        game.phase = "card_shop";
        game.turnOrder = previousOrder;
        game.turn.index = 0;
        game.turn.activeUserId = null;
        game.shopReadyUserIds = [];
        game.pendingTransfers = [];
        game.transferReadyUserIds = [];
        runBotShopping(game);

        game.publicLog.push({
          type: "ROUND",
          message: `Round ${game.roundNumber} card shop started.`,
          at: Date.now(),
        });
      }

      // Reset plans
      game.plannedAttacks = [];

      await game.save();

      await GameEvent.create({
        gameId: game._id,
        type: "ROUND_RESOLVED",
        byUserId: null,
        payload: {
          roundNumber: resolvingRoundNumber,
          kills: killedAnnouncements,
          status: game.status,
          phase: game.phase,
          turnOrder: game.turnOrder,
          activeUserId: game.turn.activeUserId,
        },
      });

      await emitGameState(gameId);
      cb?.({
        ok: true,
        kills: killedAnnouncements,
        status: game.status,
        phase: game.phase,
      });
    } catch (err) {
      console.error(err);
      cb?.({ ok: false, error: err.message });
    }
  });

  // ==========================
  // NUEVO: round:next (siguiente ronda)
  // ==========================
  socket.on("round:next", async ({ gameId }, cb) => {
    try {
      if (!gameId) return cb?.({ ok: false, error: "gameId is required" });

      const game = await Game.findById(gameId);
      if (!game) return cb?.({ ok: false, error: "Game not found" });

      if (game.status !== "active")
        return cb?.({ ok: false, error: "Game not active" });
      // Compatibilidad: ahora la nueva ronda inicia automaticamente al resolver.
      if (game.phase === "planning") {
        return cb?.({
          ok: true,
          roundNumber: game.roundNumber,
          message: "Round already started automatically.",
        });
      }

      return cb?.({
        ok: false,
        error: "Round transition is automatic after round:resolve",
      });
    } catch (err) {
      console.error(err);
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on("disconnect", () => console.log("🔴 Desconectado:", socket.id));
});

async function start() {
  await connectMongo();
  const port = process.env.PORT || 3000;
  server.listen(port, () =>
    console.log(`🚀 Server corriendo en http://localhost:${port}`),
  );
}

start();
