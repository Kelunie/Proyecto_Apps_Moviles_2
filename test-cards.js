const socketIO = require("socket.io-client");

const SERVER_URL = "http://localhost:3000";

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function emitAsync(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, resolve);
  });
}

async function getDebugGame(gameId) {
  const res = await fetch(`${SERVER_URL}/games/${gameId}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch debug game: HTTP ${res.status}`);
  }
  return res.json();
}

function createClient(userId, playerName) {
  const socket = socketIO(SERVER_URL, {
    transports: ["websocket"],
    reconnection: true,
    reconnectionDelay: 100,
  });

  return new Promise((resolve) => {
    socket.on("connect", () => {
      console.log(`✅ ${playerName} connected`);
      resolve(socket);
    });
  });
}

async function testCardRewards() {
  console.log("\n🎮 Testing Card Reward Distribution\n");

  const p1Socket = await createClient("user1", "Player 1");
  const p2Socket = await createClient("user2", "Player 2");

  await delay(500);

  let gameState = null;

  // Listen for game state updates
  p1Socket.on("game:state", (state) => {
    gameState = state;
  });

  // Create game
  console.log("📋 Creating game...");
  const createRes = await emitAsync(p1Socket, "game:create", {
    hostUserId: "user1",
    hostName: "Player 1",
  });

  if (!createRes.ok) {
    console.error("❌ Create failed:", createRes.error);
    process.exit(1);
  }

  const gameId = createRes.gameId;
  console.log(`✅ Game created: ${gameId}`);

  // Player 2 joins
  console.log("👥 Player 2 joining...");
  const joinRes = await emitAsync(p2Socket, "game:join", {
    gameId,
    userId: "user2",
    name: "Player 2",
  });

  if (!joinRes.ok) {
    console.error("❌ Join failed:", joinRes.error);
    process.exit(1);
  }
  console.log("✅ Player 2 joined");

  await delay(1000);

  // Start game
  console.log("🚀 Starting game...");
  const startRes = await emitAsync(p1Socket, "game:start", { gameId });

  if (!startRes.ok) {
    console.error("❌ Start failed:", startRes.error);
    process.exit(1);
  }
  console.log("✅ Game started");

  await delay(1500);

  // Check initial state
  if (gameState && gameState.monsters) {
    console.log(`\n🎰 Battlefield (${gameState.monsters?.length || 0}):`);
    gameState.monsters?.forEach((m) => {
      const rewardStr =
        m.reward?.card || `${m.reward?.pieces || 0} pieces` || "none";
      console.log(
        `  [${m.slotIndex}] ${m.name} (Max HP: ${m.maxHp}) → ${rewardStr}`,
      );
    });
  }

  // Both ready for planning
  console.log("\n⏳ Ready for planning phase...");
  const r1 = emitAsync(p1Socket, "round:ready", { gameId, userId: "user1" });
  const r2 = emitAsync(p2Socket, "round:ready", { gameId, userId: "user2" });

  const [res1, res2] = await Promise.all([r1, r2]);
  console.log(`  P1: ${res1.ok ? "✅" : "❌"}`);
  console.log(`  P2: ${res2.ok ? "✅" : "❌"}`);

  await delay(2000);

  // Get turn order from game state
  console.log(
    `\n👥 Public turn info: playersAhead=${gameState?.turn?.playersAheadOfYou}, isYourTurn=${gameState?.turn?.isYourTurn}, playersRemaining=${gameState?.turn?.playersRemainingThisRound}`,
  );
  console.log(
    `📋 Players: ${gameState?.players?.map((p) => `${p.name}(${p.userId})`).join(", ")}`,
  );

  // Planificación robusta: respeta turno activo y usa un monster real del battlefield
  console.log(
    "\n⚔️  Planning attacks (dynamic turn order + dynamic target)...",
  );

  const humanSocketsById = {
    user1: p1Socket,
    user2: p2Socket,
  };
  const plannedHumans = new Set();

  for (let guard = 0; guard < 20 && plannedHumans.size < 2; guard++) {
    const debugGame = await getDebugGame(gameId);
    const targetMonsterId = Array.isArray(debugGame.battlefield)
      ? debugGame.battlefield[0]
      : null;

    if (!targetMonsterId) {
      console.log("  ⚠️ No monster available in battlefield to plan attack");
      break;
    }

    const activeUserId = debugGame.turn?.activeUserId || null;
    if (!activeUserId || !humanSocketsById[activeUserId]) {
      await delay(400);
      continue;
    }

    if (plannedHumans.has(activeUserId)) {
      await delay(250);
      continue;
    }

    const socket = humanSocketsById[activeUserId];
    const ares = await emitAsync(socket, "attack:plan", {
      gameId,
      userId: activeUserId,
      weaponId: "dagger",
      targets: [targetMonsterId],
    });

    console.log(
      `  ${activeUserId}: ${ares.ok ? "✅" : "❌ " + (ares.error || "unknown error")} (target=${targetMonsterId})`,
    );

    if (ares.ok) {
      plannedHumans.add(activeUserId);
    }

    await delay(500);
  }

  if (plannedHumans.size < 2) {
    console.log(
      `  ⚠️ Human planning incomplete (${plannedHumans.size}/2). Resolve may fail if a player is missing.`,
    );
  }

  await delay(2000);

  // Resolve
  console.log("\n⚡ Resolving combat...");
  const resolveRes = await emitAsync(p1Socket, "round:resolve", { gameId });

  if (!resolveRes.ok) {
    console.error("❌ Resolve failed:", resolveRes.error);
  } else {
    console.log("✅ Combat resolved");
  }

  await delay(2000);

  // Check final state
  console.log("\n🏆 Final Result:");
  if (gameState?.players) {
    gameState.players.forEach((p) => {
      const cardList = p.cards?.length
        ? `[${p.cards.join(", ")}]`
        : "[no cards]";
      console.log(
        `  ${p.name}: VP=${p.victoryPoints}, Pieces=${p.pieces}, Cards=${cardList}`,
      );
    });
  }

  if (gameState?.publicLog) {
    const kills = gameState.publicLog.filter((l) => l.type === "KILL");
    if (kills.length > 0) {
      console.log(`\n📝 Kill announcements:`);
      kills.forEach((log) => {
        console.log(`  - ${log.message}`);
      });
    }
  }

  console.log("\n✅ Test completed\n");

  p1Socket.disconnect();
  p2Socket.disconnect();
  process.exit(0);
}

testCardRewards().catch((err) => {
  console.error("❌ Error:", err.message);
  process.exit(1);
});
