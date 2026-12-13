import type { CpuDifficulty, PlayerSlot } from "@elemental-clash/shared";
import { isAttackInActiveWindow } from "../combat/attacks.js";
import type { FighterCoreState } from "../types/fighter.js";
import { createPlayerInput, EMPTY_PLAYER_INPUT, type PlayerInput } from "../types/input.js";
import type { ArenaWorldState } from "../types/world.js";

interface DifficultyTuning {
  readonly decisionIntervalTicks: number;
  readonly blockChance: number;
  readonly jumpProjectileChance: number;
  readonly attackAggression: number;
  readonly comboCancelChance: number;
  readonly specialChance: number;
  readonly ultimateChance: number;
}

const DIFFICULTY_TUNING: Record<CpuDifficulty, DifficultyTuning> = {
  easy: {
    decisionIntervalTicks: 14,
    blockChance: 0.25,
    jumpProjectileChance: 0.22,
    attackAggression: 0.35,
    comboCancelChance: 0.2,
    specialChance: 0.18,
    ultimateChance: 0.28,
  },
  normal: {
    decisionIntervalTicks: 7,
    blockChance: 0.62,
    jumpProjectileChance: 0.6,
    attackAggression: 0.62,
    comboCancelChance: 0.62,
    specialChance: 0.48,
    ultimateChance: 0.72,
  },
  hard: {
    decisionIntervalTicks: 3,
    blockChance: 0.86,
    jumpProjectileChance: 0.85,
    attackAggression: 0.84,
    comboCancelChance: 0.88,
    specialChance: 0.74,
    ultimateChance: 0.94,
  },
};

/**
 * Deterministic 0..1 pseudo-random roll derived from world tick and salt.
 * Keeps game-core 100% deterministic without calling Math.random().
 */
function deterministicRoll(tick: number, salt: number): number {
  let x = (tick * 2654435761 + salt * 1597334677) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 1274126177) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function getPreferredMeleeRange(fighter: FighterCoreState): number {
  switch (fighter.element) {
    case "water":
      return 155;
    case "earth":
      return 145;
    case "air":
      return 135;
    case "fire":
      return 140;
  }
}

function hasIncomingProjectileThreat(
  world: ArenaWorldState,
  self: FighterCoreState,
): { threatening: boolean; distance: number; isUltimate: boolean } {
  for (const proj of world.projectiles) {
    if (proj.ownerSlot === self.slot) continue;
    const dx = self.transform.x - proj.x;
    const movingTowardSelf = (dx > 0 && proj.velocityX > 0) || (dx < 0 && proj.velocityX < 0);
    const distance = Math.abs(dx);
    if (movingTowardSelf && distance < 340) {
      return { threatening: true, distance, isUltimate: proj.isUltimate };
    }
  }
  return { threatening: false, distance: Infinity, isUltimate: false };
}

function isOpponentAttackThreatening(
  self: FighterCoreState,
  opponent: FighterCoreState,
  distance: number,
): { threatening: boolean; isLowEarthquake: boolean } {
  const active = opponent.activeAttack;
  if (!active) {
    return { threatening: false, isLowEarthquake: false };
  }

  const def = active.definition;
  if (def.id === "earth-tectonic-earthquake" && distance < 480) {
    return { threatening: true, isLowEarthquake: true };
  }

  // Threat exists during late startup or active frames if within reach
  const nearActive =
    active.frame >= Math.max(0, def.startupFrames - 4) ||
    isAttackInActiveWindow(def, active.frame);
  const reach = def.hitbox.offsetX + def.hitbox.width / 2 + self.width / 2 + 24;

  return {
    threatening: nearActive && !def.projectile && distance <= reach,
    isLowEarthquake: false,
  };
}

/**
 * Pure, deterministic fighting-game AI controller.
 * Computes a PlayerInput for `slot` using only ArenaWorldState and difficulty.
 */
export function computeCpuInput(
  world: ArenaWorldState,
  slot: PlayerSlot,
  difficulty: CpuDifficulty = "normal",
): PlayerInput {
  if (world.roundPhase !== "FIGHTING" || world.winnerSlot !== null) {
    return EMPTY_PLAYER_INPUT;
  }

  const selfIndex = slot === "p1" ? 0 : 1;
  const oppIndex = slot === "p1" ? 1 : 0;
  const self = world.fighters[selfIndex];
  const opponent = world.fighters[oppIndex];

  if (self.state === "DEFEATED" || opponent.state === "DEFEATED") {
    return EMPTY_PLAYER_INPUT;
  }

  const tuning = DIFFICULTY_TUNING[difficulty];
  const dx = opponent.transform.x - self.transform.x;
  const distance = Math.abs(dx);
  const towardRight = dx > 0;
  const moveToward = towardRight ? { right: true } : { left: true };
  const moveAway = towardRight ? { left: true } : { right: true };

  const salt = selfIndex === 0 ? 17 : 53;
  const actionBucket = Math.floor(world.tick / tuning.decisionIntervalTicks);
  const reactionRoll = deterministicRoll(actionBucket, salt + 1);
  const offenseRoll = deterministicRoll(actionBucket, salt + 2);
  const styleRoll = deterministicRoll(actionBucket, salt + 3);

  // Release attack buttons for 1 tick if held on previous tick so rising-edge detection fires cleanly
  const canPressLight = !self.previousInput.lightAttack;
  const canPressHeavy = !self.previousInput.heavyAttack;
  const canPressSpecial = !self.previousInput.special;
  const canPressUltimate = !self.previousInput.ultimate;

  // 1. Combo cancel follow-ups when our current attack just connected!
  if (self.activeAttack?.hasConnected) {
    if (offenseRoll < tuning.comboCancelChance) {
      const cancels = self.activeAttack.definition.cancelInto;
      if (cancels.includes("ultimate") && self.energy >= 100 && canPressUltimate) {
        return createPlayerInput({ ultimate: true });
      }
      if (
        cancels.includes("special") &&
        self.energy >= 20 &&
        self.specialCooldownFrames === 0 &&
        canPressSpecial &&
        styleRoll < tuning.specialChance + 0.2
      ) {
        return createPlayerInput({ special: true });
      }
      if (cancels.includes("heavy") && canPressHeavy) {
        return createPlayerInput({ heavyAttack: true });
      }
      if (cancels.includes("light") && canPressLight) {
        return createPlayerInput({ lightAttack: true });
      }
    }
    return EMPTY_PLAYER_INPUT;
  }

  // 2. Reactive defense against incoming projectiles
  const projThreat = hasIncomingProjectileThreat(world, self);
  if (projThreat.threatening && self.grounded) {
    // Jump over normal projectiles at good range; block huge Tidal Wave or close shots
    if (
      !projThreat.isUltimate &&
      projThreat.distance > 120 &&
      projThreat.distance < 300 &&
      reactionRoll < tuning.jumpProjectileChance
    ) {
      return createPlayerInput({ ...moveToward, jump: true });
    }
    if (reactionRoll < tuning.blockChance + 0.15) {
      return createPlayerInput({ block: true });
    }
  }

  // 3. Reactive defense against incoming melee attacks & Doran's jumpable Earthquake
  const meleeThreat = isOpponentAttackThreatening(self, opponent, distance);
  if (meleeThreat.threatening && self.grounded) {
    if (meleeThreat.isLowEarthquake && reactionRoll < tuning.jumpProjectileChance) {
      return createPlayerInput({ ...moveToward, jump: true });
    }
    if (reactionRoll < tuning.blockChance) {
      return createPlayerInput({ block: true });
    }
  }

  // 4. Deploy 100-energy Ultimate when opponent is in optimal elemental range
  if (self.energy >= 100 && self.grounded && canPressUltimate && offenseRoll < tuning.ultimateChance) {
    const inUltRange =
      self.element === "water"
        ? distance < 950
        : self.element === "earth"
          ? distance < 420 && opponent.grounded
          : self.element === "air"
            ? distance < 250
            : distance < 270;
    if (inUltRange) {
      return createPlayerInput({ ultimate: true });
    }
  }

  // 5. Element-aware Special usage (>= 20 energy, off cooldown)
  if (
    self.energy >= 20 &&
    self.specialCooldownFrames === 0 &&
    self.grounded &&
    canPressSpecial &&
    offenseRoll < tuning.specialChance
  ) {
    if ((self.element === "fire" || self.element === "earth") && distance > 240 && distance < 780) {
      return createPlayerInput({ special: true });
    }
    if (self.element === "water" && distance > 145 && distance < 260) {
      return createPlayerInput({ special: true });
    }
    if (self.element === "air" && distance > 175 && distance < 350) {
      return createPlayerInput({ special: true });
    }
  }

  // 6. Close-range melee offense & footsies
  const meleeRange = getPreferredMeleeRange(self);
  if (distance <= meleeRange) {
    if (offenseRoll < tuning.attackAggression) {
      // Favor faster light pokes up close and heavy strikes on whiff/mid-melee
      if (styleRoll < 0.58 && canPressLight) {
        return createPlayerInput({ lightAttack: true });
      }
      if (canPressHeavy) {
        return createPlayerInput({ heavyAttack: true });
      }
      if (canPressLight) {
        return createPlayerInput({ lightAttack: true });
      }
    }

    // Occasional micro-spacing or brief guard in neutral
    if (styleRoll > 0.82 && self.grounded) {
      return createPlayerInput({ block: true });
    }
    if (styleRoll < 0.14 && distance < 105) {
      return createPlayerInput(moveAway);
    }
    return EMPTY_PLAYER_INPUT;
  }

  // 7. Mid/long range approach (with occasional agile jump-in for Aeris / pressure)
  if (
    self.grounded &&
    distance > 220 &&
    distance < 340 &&
    (self.element === "air" ? styleRoll > 0.72 : styleRoll > 0.89)
  ) {
    return createPlayerInput({ ...moveToward, jump: true });
  }

  // Mid-air jump-in attack as CPU descends near opponent
  if (!self.grounded && distance < 175 && self.transform.velocityJump < 0 && canPressHeavy) {
    return createPlayerInput({ ...moveToward, heavyAttack: true });
  }

  return createPlayerInput(moveToward);
}
