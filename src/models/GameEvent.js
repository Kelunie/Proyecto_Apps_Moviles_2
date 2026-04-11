const mongoose = require("mongoose");

const GameEventSchema = new mongoose.Schema(
  {
    gameId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Game",
      required: true,
    },
    sequence: { type: Number, default: null },
    type: { type: String, required: true }, // e.g. PLAYER_JOINED, GAME_STARTED, ATTACK_PLANNED, ROUND_RESOLVED
    category: { type: String, default: null },
    visibility: {
      type: String,
      enum: ["public", "private", "system"],
      default: "public",
    },
    summary: { type: String, default: "" },
    byUserId: { type: String, default: null },
    actor: {
      type: {
        userId: { type: String, default: null },
        name: { type: String, default: null },
      },
      default: null,
    },
    phase: { type: String, default: null },
    roundNumber: { type: Number, default: null },
    payload: { type: Object, default: {} },
  },
  { timestamps: true },
);

GameEventSchema.index({ gameId: 1, sequence: 1 });
GameEventSchema.index({ gameId: 1, createdAt: 1 });

module.exports = mongoose.model("GameEvent", GameEventSchema);
