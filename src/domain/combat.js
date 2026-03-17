/**
 * Combat mechanics: weapons, damage calculation, effects
 */

function weaponToDamageAndTargets({ weaponId, targets }) {
  // Weapon damage and effect system:
  // dagger: 3 damage, always available
  // poison: 1 damage + poison effect (1 damage/turn)
  // ice: 3 damage + frozen effect (1 turn)
  // double_swords: 1 target = 4 damage, 2 targets = 2 each
  // grenade: 6 damage
  // dynamite: 0 immediate damage, 10 damage scheduled for next attack phase

  const t = Array.isArray(targets) ? targets : [];

  switch (weaponId) {
    case "dagger":
      return { mode: "direct", perTargetDamage: [3], extra: null };

    case "poison":
      return {
        mode: "direct_with_poison",
        perTargetDamage: [1],
        extra: { poisonDamage: 1, poisonTurns: 9999 },
      };

    case "ice":
      return {
        mode: "direct_with_frozen",
        perTargetDamage: [3],
        extra: { frozenTurns: 1 },
      };

    case "double_swords":
      if (t.length <= 1)
        return { mode: "direct", perTargetDamage: [4], extra: null };
      // 2 targets: 2 damage each
      return { mode: "split", perTargetDamage: [2, 2], extra: null };

    case "grenade":
      return { mode: "direct", perTargetDamage: [6], extra: null };

    case "dynamite":
      return {
        mode: "scheduled_dynamite",
        perTargetDamage: [0],
        extra: { pendingDamage: 10 },
      };

    default:
      return null;
  }
}

module.exports = {
  weaponToDamageAndTargets,
};
