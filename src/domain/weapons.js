const WEAPONS = {
  // Ataque base disponible siempre
  dagger: {
    id: "dagger",
    name: "Dagger",
    type: "attack",
    subtype: "basic",
    purchasable: false,
    cost: 0,
    baseDamage: 3,
    maxTargets: 1,
    imageUrl: "/cards/Dagger.png",
    ui: {
      borderColor: "#4c5259",
      glowColor: "#16181c",
      label: "Basic Attack",
    },
  },

  // Cartas especiales de ataque
  poison: {
    id: "poison",
    name: "Poison",
    type: "attack",
    subtype: "special",
    purchasable: true,
    cost: 1,
    baseDamage: 1,
    maxTargets: 1,
    imageUrl: "/cards/Poison.png",
    effect: { kind: "poison", damagePerTurn: 1, turns: 9999 },
    ui: {
      borderColor: "#c79a2b",
      glowColor: "#6e5214",
      label: "Special Attack",
    },
  },
  ice: {
    id: "ice",
    name: "Ice",
    type: "attack",
    subtype: "special",
    purchasable: true,
    cost: 2,
    baseDamage: 3,
    maxTargets: 1,
    imageUrl: "/cards/Ice.png",
    effect: { kind: "frozen", turns: 1 },
    ui: {
      borderColor: "#c79a2b",
      glowColor: "#6e5214",
      label: "Special Attack",
    },
  },
  double_swords: {
    id: "double_swords",
    name: "Double Swords",
    type: "attack",
    subtype: "special",
    purchasable: true,
    cost: 2,
    // 1 target = 4 dmg, 2 targets = 2 dmg cada uno
    baseDamage: 4,
    maxTargets: 2,
    imageUrl: "/cards/Double_Swords.png",
    ui: {
      borderColor: "#c79a2b",
      glowColor: "#6e5214",
      label: "Special Attack",
    },
  },
  grenade: {
    id: "grenade",
    name: "Grenade",
    type: "attack",
    subtype: "special",
    purchasable: true,
    cost: 3,
    baseDamage: 6,
    maxTargets: 1,
    imageUrl: "/cards/Grenade.png",
    ui: {
      borderColor: "#c79a2b",
      glowColor: "#6e5214",
      label: "Special Attack",
    },
  },
  dynamite: {
    id: "dynamite",
    name: "Dynamite",
    type: "attack",
    subtype: "special",
    purchasable: true,
    cost: 3,
    baseDamage: 0,
    maxTargets: 1,
    imageUrl: "/cards/Dynamite.png",
    effect: { kind: "scheduled_dynamite", pendingDamage: 10, turns: 1 },
    ui: {
      borderColor: "#c79a2b",
      glowColor: "#6e5214",
      label: "Special Attack",
    },
  },

  // Soporte / utilidades
  scanner: {
    id: "scanner",
    name: "Scanner",
    type: "support",
    subtype: "support",
    phase: "vp_transfer",
    purchasable: true,
    cost: 1,
    imageUrl: "/cards/Scanner.png",
    ui: {
      borderColor: "#7d43c9",
      glowColor: "#3a1a66",
      label: "Support",
    },
  },
  change_order: {
    id: "change_order",
    name: "Change Order",
    type: "support",
    subtype: "support",
    phase: "planning",
    purchasable: true,
    cost: 2,
    imageUrl: "/cards/Change_Order.png",
    ui: {
      borderColor: "#7d43c9",
      glowColor: "#3a1a66",
      label: "Support",
    },
  },
};

function getWeapon(weaponId) {
  return WEAPONS[weaponId] || null;
}

function getWeaponIdsByType(type) {
  return Object.values(WEAPONS)
    .filter((weapon) => weapon.type === type)
    .map((weapon) => weapon.id);
}

function getWeaponIdsBySubtype(subtype) {
  return Object.values(WEAPONS)
    .filter((weapon) => weapon.subtype === subtype)
    .map((weapon) => weapon.id);
}

function getWeaponIdsByPhase(phase) {
  return Object.values(WEAPONS)
    .filter((weapon) => weapon.phase === phase)
    .map((weapon) => weapon.id);
}

function getPurchasableWeapons() {
  return Object.values(WEAPONS).filter((weapon) => weapon.purchasable);
}

module.exports = {
  WEAPONS,
  getWeapon,
  getWeaponIdsByType,
  getWeaponIdsBySubtype,
  getWeaponIdsByPhase,
  getPurchasableWeapons,
};
