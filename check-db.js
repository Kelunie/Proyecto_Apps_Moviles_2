const Game = require("./src/models/Game");
const mongoose = require("mongoose");

async function checkDatabase() {
  try {
    await mongoose.connect(
      process.env.MONGODB_URI || "mongodb://localhost:27017/game_db",
    );

    // Get the last game created
    const game = await Game.findOne().sort({ createdAt: -1 });

    if (!game) {
      console.log("No games found in database");
      process.exit(0);
    }

    console.log(`\n🔍 Checking last game: ${game._id}`);
    console.log(`  Status: ${game.status}`);
    console.log(`  Phase: ${game.phase}`);
    console.log(`  Battlefield: ${JSON.stringify(game.battlefield)}`);
    console.log(
      `  monstersById type: ${game.monstersById?.constructor?.name || "unknown"}`,
    );
    console.log(`  monstersById keys: ${Object.keys(game.monstersById || {})}`);

    if (game.monstersById) {
      console.log(`\n🎰 Monsters in DB:`);
      for (const [mId, monster] of Object.entries(game.monstersById)) {
        console.log(`  ${mId}: ${monster?.name || "NO NAME"}`);
      }
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  }
}

checkDatabase();
