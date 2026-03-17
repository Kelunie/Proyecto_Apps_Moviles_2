const http = require("http");
const socketIO = require("socket.io-client");

const SERVER_URL = "http://localhost:3000";

let gameId = null;
let players = [];

async function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createClient() {
  return socketIO(SERVER_URL, {
    transports: ["websocket"],
    reconnection: true,
    reconnectionDelay: 100,
  });
}

async function testRewardDistribution() {
  console.log("\n📋 Testing Monster Reward Distribution...\n");

  const clients = [createClient(), createClient()];
  let readyCount = 0;

  await new Promise((resolve) => {
    clients.forEach((client, idx) => {
      client.on("connect", () => {
        console.log(`✅ Client ${idx + 1} connected`);
        readyCount++;
        if (readyCount === 2) resolve();
      });
    });
  });

  await delay(500);

  // Create game with 2 real players
  console.log("🎮 Creating game...");
  const gameResponse = await new Promise((resolve) => {
    clients[0].emit(
      "game:create",
      { hostUserId: "user1", hostName: "Player 1" },
      (res) => {
        resolve(res);
      },
    );
  });

  if (!gameResponse.ok) {
    console.error("❌ Failed to create game:", gameResponse.error);
    process.exit(1);
  }

  gameId = gameResponse.gameId;
  console.log(`✅ Game created: ${gameId}`);

  // Second player joins
  console.log("👥 Second player joining...");
  const joinResponse = await new Promise((resolve) => {
    clients[1].emit(
      "game:join",
      { gameId, userId: "user2", name: "Player 2" },
      (res) => {
        resolve(res);
      },
    );
  });

  if (!joinResponse.ok) {
    console.error("❌ Failed to join game:", joinResponse.error);
    process.exit(1);
  }

  console.log("✅ Player 2 joined");
  await delay(500);

  // Start game
  console.log("🚀 Starting game...");
  const startResponse = await new Promise((resolve) => {
    clients[0].emit("game:start", { gameId }, (res) => {
      resolve(res);
    });
  });

  if (!startResponse.ok) {
    console.error("❌ Failed to start game:", startResponse.error);
    process.exit(1);
  }

  console.log("✅ Game started");
  await delay(1000);

  // Both players ready for vp_transfer -> planning
  console.log("⏳ Both players ready for planning phase...");

  await new Promise((resolve) => {
    let readyCount = 0;
    const onReady = () => {
      readyCount++;
      if (readyCount === 2) resolve();
    };

    clients[0].emit("round:ready", { gameId, userId: "user1" }, (res) => {
      console.log(`  Player 1 ready: ${res.ok ? "✅" : "❌"}`);
      onReady();
    });

    clients[1].emit("round:ready", { gameId, userId: "user2" }, (res) => {
      console.log(`  Player 2 ready: ${res.ok ? "✅" : "❌"}`);
      onReady();
    });
  });

  await delay(1000);

  // Get game state to see monsters
  let gameState = await new Promise((resolve) => {
    clients[0].once("game:state", (state) => {
      resolve(state);
    });
    clients[0].emit("game:state", { gameId });
  });

  console.log(`\n🎰 Battlefield monsters: ${gameState.battlefield.length}`);
  gameState.battlefield.forEach((mId, idx) => {
    const m = gameState.monstersById[mId];
    if (m) {
      console.log(
        `  Slot ${idx}: ${m.name} (HP: ${m.hp}/${m.maxHp}, Reward: ${
          m.reward?.card || m.reward?.pieces || "none"
        })`,
      );
    }
  });

  // Both players attack (dagger on m1 to kill it quickly)
  console.log("\n⚔️  Planning attacks...");

  await new Promise((resolve) => {
    let planCount = 0;
    const onPlan = () => {
      planCount++;
      if (planCount === 2) resolve();
    };

    clients[0].emit(
      "attack:plan",
      {
        gameId,
        userId: "user1",
        weaponId: "dagger",
        targets: ["m1"],
      },
      (res) => {
        console.log(`  Player 1 planned: ${res.ok ? "✅" : "❌"}`);
        onPlan();
      },
    );

    clients[1].emit(
      "attack:plan",
      {
        gameId,
        userId: "user2",
        weaponId: "dagger",
        targets: ["m1"],
      },
      (res) => {
        console.log(`  Player 2 planned: ${res.ok ? "✅" : "❌"}`);
        onPlan();
      },
    );
  });

  await delay(1000);

  // Resolve combat (should kill m1)
  console.log("⚡ Resolving combat...");
  const resolveResponse = await new Promise((resolve) => {
    clients[0].emit("round:resolve", { gameId }, (res) => {
      resolve(res);
    });
  });

  if (!resolveResponse.ok) {
    console.error("❌ Failed to resolve:", resolveResponse.error);
    process.exit(1);
  }

  console.log("✅ Combat resolved");
  await delay(1000);

  // Get final game state
  gameState = await new Promise((resolve) => {
    clients[0].once("game:state", (state) => {
      resolve(state);
    });
    clients[0].emit("game:state", { gameId });
  });

  console.log("\n🏆 Final Player States:");
  gameState.players.forEach((p) => {
    console.log(
      `  ${p.name}: VP=${p.victoryPoints}, Pieces=${p.pieces}, Cards=[${p.cards?.join(", ") || "none"}]`,
    );
  });

  // Verify kills happened
  if (gameState.publicLog) {
    const killLogs = gameState.publicLog.filter((l) => l.type === "KILL");
    console.log(`\n📝 Kill Announcements: ${killLogs.length}`);
    killLogs.forEach((log) => {
      console.log(`  - ${log.message}`);
    });
  }

  console.log("\n✅ Reward distribution test completed!");

  // Cleanup
  clients.forEach((c) => c.disconnect());
  process.exit(0);
}

testRewardDistribution().catch((err) => {
  console.error("❌ Test failed:", err.message);
  process.exit(1);
});
