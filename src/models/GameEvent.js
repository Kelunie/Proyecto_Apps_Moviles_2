const mongoose = require("mongoose");

const GameEventSchema = new mongoose.Schema(
  {
    gameId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Game",
      required: true,
    },
    type: { type: String, required: true }, // e.g. PLAYER_JOINED, GAME_STARTED, ATTACK_PLANNED, ROUND_RESOLVED
    byUserId: { type: String, default: null },
    payload: { type: Object, default: {} },
  },
  { timestamps: true },
);

module.exports = mongoose.model("GameEvent", GameEventSchema);
