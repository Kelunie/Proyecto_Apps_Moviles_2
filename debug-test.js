const socketIO = require("socket.io-client");

const SERVER_URL = "http://localhost:3000";

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createClient() {
  return new Promise((resolve) => {
    const socket = socketIO(SERVER_URL, {
      transports: ["websocket"],
      reconnection: true,
      reconnectionDelay: 100,
    });

    socket.on("connect", () => {
      console.log(`✅ Connected`);
      resolve(socket);
    });
  });
}

async function test() {
  console.log("\n🧪 Debug Test\n");

  const p1 = await createClient();
  const p2 = await createClient();

  await delay(500);

  let gameState = null;
  p1.on("game:state", (state) => {
    gameState = state;
    console.log("📨 Got game:state");
  });

  // Create
  console.log("Creating game...");
  const createRes = await new Promise((resolve) => {
    p1.emit(
      "game:create",
      { hostUserId: "user1", hostName: "Player 1" },
      resolve,
    );
  });
  const gameId = createRes.gameId;
  console.log(`Game ID: ${gameId}`);

  // Join
  console.log("Player 2 joining...");
  await new Promise((resolve) => {
    p2.emit(
      "game:join",
      { gameId, userId: "user2", name: "Player 2" },
      resolve,
    );
  });

  await delay(1000);

  console.log("Starting game...");
  await new Promise((resolve) => {
    p1.emit("game:start", { gameId }, resolve);
  });

  await delay(2000);

  console.log("\n🔍 Game state after start:");
  console.log(`  Status: ${gameState?.status}`);
  console.log(`  Phase: ${gameState?.phase}`);
  console.log(`  Round: ${gameState?.roundNumber}`);
  console.log(`  Players: ${gameState?.players?.length}`);
  console.log(`  Public Monsters: ${gameState?.monsters?.length}`);
  console.log(`  Reserve count: ${gameState?.reserveCount}`);

  if (gameState?.monsters && gameState.monsters.length > 0) {
    console.log(`\n🎰 Battlefield monsters:`);
    gameState.monsters.forEach((m) => {
      const rewardStr =
        m.reward?.card || `${m.reward?.pieces || 0} pieces` || "none";
      console.log(
        `  [${m.slotIndex}] ${m.name} (Max HP: ${m.maxHp}, Reward: ${rewardStr})`,
      );
    });
  }

  p1.disconnect();
  p2.disconnect();
  process.exit(0);
}

test().catch((err) => {
  console.error("❌ Error:", err.message);
  process.exit(1);
});
