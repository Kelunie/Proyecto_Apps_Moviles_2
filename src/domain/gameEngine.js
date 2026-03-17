function shuffle(array) {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildPairs(players) {
  // requisito del profe: parejas aleatorias
  const ids = shuffle(players.map((p) => p.userId));

  const pairs = [];
  for (let i = 0; i < ids.length; i += 2) {
    const a = ids[i];
    const b = ids[i + 1];

    // si es impar (7,9 jugadores), dejamos a uno "solo" (ajuste permitido por el profe)
    // o podrías forzar solo número par en lobby.
    const members = b ? [a, b] : [a];

    pairs.push({
      pairId: `pair_${Math.random().toString(16).slice(2)}`,
      members,
    });
  }
  return pairs;
}

function computeTurnOrder(players, opts = {}) {
  const randomTie = new Map(
    shuffle(players.map((p) => p.userId)).map((id, idx) => [id, idx]),
  );

  const sorted = [...players].sort((a, b) => {
    const vpDiff = (b.victoryPoints || 0) - (a.victoryPoints || 0);
    if (vpDiff !== 0) return vpDiff;

    return (randomTie.get(a.userId) || 0) - (randomTie.get(b.userId) || 0);
  });

  return sorted.map((p) => p.userId);
}

function createMonsters() {
  // Pool de 10: por partida se usan 3 en battlefield y 4 en reserve
  const monsters = [
    {
      monsterId: "m1",
      name: "Wraith",
      imageUrl: "/monsters/Wraith.png",
      hp: 4,
      maxHp: 4,
      vpReward: 4,
      reward: { card: "poison" },
      effects: [],
    },
    {
      monsterId: "m2",
      name: "Banshee",
      imageUrl: "/monsters/Banshee.png",
      hp: 5,
      maxHp: 5,
      vpReward: 6,
      reward: { card: "ice" },
      effects: [],
    },
    {
      monsterId: "m3",
      name: "Zombie",
      imageUrl: "/monsters/Zombie.png",
      hp: 6,
      maxHp: 6,
      vpReward: 6,
      reward: { card: "double_swords" },
      effects: [],
    },
    {
      monsterId: "m4",
      name: "Ghoul",
      imageUrl: "/monsters/Ghoul.png",
      hp: 7,
      maxHp: 7,
      vpReward: 7,
      reward: { card: "grenade" },
      effects: [],
    },
    {
      monsterId: "m5",
      name: "Specter",
      imageUrl: "/monsters/Specter.png",
      hp: 8,
      maxHp: 8,
      vpReward: 8,
      reward: { card: "dynamite" },
      effects: [],
    },
    {
      monsterId: "m6",
      name: "Werewolf",
      imageUrl: "/monsters/Werewolf.png",
      hp: 8,
      maxHp: 8,
      vpReward: 9,
      reward: { pieces: 1 },
      effects: [],
    },
    {
      monsterId: "m7",
      name: "Vampire",
      imageUrl: "/monsters/Vampire.png",
      hp: 9,
      maxHp: 9,
      vpReward: 10,
      reward: { pieces: 2 },
      effects: [],
    },
    {
      monsterId: "m8",
      name: "Pumpkin Head",
      imageUrl: "/monsters/Pumpkin_Head.png",
      hp: 5,
      maxHp: 5,
      vpReward: 5,
      reward: { pieces: 3 },
      effects: [],
    },
    {
      monsterId: "m9",
      name: "Reaper",
      imageUrl: "/monsters/Reaper.png",
      hp: 11,
      maxHp: 11,
      vpReward: 11,
      reward: { pieces: 4 },
      effects: [],
    },
    {
      monsterId: "m10",
      name: "Abomination",
      imageUrl: "/monsters/Abomination.png",
      hp: 12,
      maxHp: 12,
      vpReward: 12,
      reward: { pieces: 5 },
      effects: [],
    },
  ];

  const shuffledMonsterIds = shuffle(monsters.map((m) => m.monsterId));
  const selectedMonsterIds = shuffledMonsterIds.slice(0, 7);

  const monstersById = {};
  for (const m of monsters) {
    if (selectedMonsterIds.includes(m.monsterId)) {
      monstersById[m.monsterId] = m;
    }
  }

  return {
    battlefield: selectedMonsterIds.slice(0, 3),
    reserve: selectedMonsterIds.slice(3),
    monstersById,
  };
}

module.exports = { buildPairs, computeTurnOrder, createMonsters };
