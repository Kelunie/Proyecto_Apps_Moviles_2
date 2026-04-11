const mongoose = require("mongoose");

const PlayerSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    name: { type: String, required: true },

    victoryPoints: { type: Number, default: 5 },
    pieces: { type: Number, default: 0 },
    isBot: { type: Boolean, default: false },

    pairId: { type: String, default: null },
    cards: { type: [String], default: [] }, // cartas obtenidas: poison, ice, double_swords, grenade, dynamite
  },
  { _id: false },
);

const MonsterEffectSchema = new mongoose.Schema(
  {
    type: { type: String }, // "poison" | "frozen" | "dynamite" | etc
    byUserId: { type: String, default: null },
    value: { type: Number, default: 0 },
    turnsLeft: { type: Number, default: 0 },
  },
  { _id: false },
);

const MonsterStateSchema = new mongoose.Schema(
  {
    monsterId: { type: String, required: true },
    name: { type: String, required: true },
    imageUrl: { type: String, default: null },

    hp: { type: Number, required: true },
    maxHp: { type: Number, required: true },

    vpReward: { type: Number, default: 0 },
    reward: { type: Object, default: {} },

    effects: { type: [MonsterEffectSchema], default: [] },
  },
  { _id: false },
);

const PairSchema = new mongoose.Schema(
  {
    pairId: { type: String, required: true },
    members: { type: [String], default: [] }, // idealmente 2; permitimos 1 si jugadores impar
  },
  { _id: false },
);

const PlannedAttackSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    weaponId: { type: String, required: true },
    supportCardIds: { type: [String], default: [] },
    consumedCardIds: { type: [String], default: [] },
    desiredAttackPosition: { type: Number, default: null },
    targets: { type: [String], default: [] }, // monsterId(s)
    createdAt: { type: Number, default: () => Date.now() },
  },
  { _id: false },
);

const VictoryTransferSchema = new mongoose.Schema(
  {
    fromUserId: { type: String, required: true },
    toUserId: { type: String, required: true },
    amount: { type: Number, required: true },
    roundNumber: { type: Number, required: true },
    createdAt: { type: Number, default: () => Date.now() },
  },
  { _id: false },
);

const PublicLogEntrySchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    message: { type: String, required: true },
    sequence: { type: Number, default: null },
    at: { type: Number, default: () => Date.now() },
  },
  { _id: false },
);

const GameSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ["lobby", "active", "finished", "cancelled"],
      default: "lobby",
    },

    phase: {
      type: String,
      enum: [
        "lobby",
        "pairing",
        "card_shop",
        "vp_transfer",
        "planning",
        "resolving",
        "round_end",
        "finished",
        "cancelled",
      ],
      default: "lobby",
    },

    hostUserId: { type: String, required: true },

    inviteCode: { type: String, required: true },

    players: { type: [PlayerSchema], default: [] },

    pairs: { type: [PairSchema], default: [] },

    roundNumber: { type: Number, default: 1 },

    turnOrder: { type: [String], default: [] },

    turn: {
      type: {
        index: { type: Number, default: 0 },
        activeUserId: { type: String, default: null },
      },
      default: () => ({ index: 0, activeUserId: null }),
    },

    battlefield: { type: [String], default: [] }, // 3 monsterIds
    reserve: { type: [String], default: [] }, // 4 monsterIds

    // Recomendado: Map para claves dinámicas tipo "m1", "m2", etc.
    monstersById: {
      type: Map,
      of: MonsterStateSchema,
      default: () => new Map(),
    },

    plannedAttacks: { type: [PlannedAttackSchema], default: [] },

    pendingTransfers: { type: [VictoryTransferSchema], default: [] },

    shopReadyUserIds: { type: [String], default: [] },

    transferReadyUserIds: { type: [String], default: [] },

    publicLog: { type: [PublicLogEntrySchema], default: [] },

    eventSequence: { type: Number, default: 0 },

    version: { type: Number, default: 0 },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Game", GameSchema);
