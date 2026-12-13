import type { ArenaBoundsConfig, FighterPhysicsConfig } from "@elemental-clash/shared";
import { getCharacterDefinition } from "../characters/roster.js";
import type {
  ActiveAttackState,
  AttackDefinition,
  AttackType,
  CombatEvent,
  RectBox,
} from "../types/combat.js";
import type { FighterCoreState } from "../types/fighter.js";
import type { PlayerInput } from "../types/input.js";
import {
  computeComboScaledDamage,
  getAttackDefinition,
  getAttackTotalFrames,
  isAttackInActiveWindow,
} from "./attacks.js";
import { boxesOverlap, getActiveAttackHitbox, getFighterHurtbox, getOverlapCenter } from "./hitboxes.js";

export const INPUT_BUFFER_FRAMES = 6;
export const SPECIAL_COOLDOWN_FRAMES = 24;
export const KNOCKBACK_GROUND_DECEL = 2200;
export const DEFENDER_HIT_ENERGY_GAIN = 6;
export const DEFENDER_BLOCK_ENERGY_GAIN = 5;
export const ATTACKER_BLOCK_ENERGY_GAIN = 3;

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function isActionableState(fighter: FighterCoreState): boolean {
  return (
    fighter.state !== "DEFEATED" &&
    fighter.hitstunFrames === 0 &&
    fighter.blockstunFrames === 0 &&
    fighter.activeAttack === null
  );
}

export function detectPressedAttack(
  input: PlayerInput,
  previousInput: PlayerInput,
): AttackType | null {
  if (input.ultimate && !previousInput.ultimate) return "ultimate";
  if (input.special && !previousInput.special) return "special";
  if (input.heavyAttack && !previousInput.heavyAttack) return "heavy";
  if (input.lightAttack && !previousInput.lightAttack) return "light";
  return null;
}

export function captureBufferedAttack(
  fighter: FighterCoreState,
  input: PlayerInput,
  tick: number,
): FighterCoreState {
  const pressed = detectPressedAttack(input, fighter.previousInput);
  if (pressed) {
    return {
      ...fighter,
      bufferedAttack: {
        type: pressed,
        expiresAtTick: tick + INPUT_BUFFER_FRAMES,
      },
      previousInput: input,
    };
  }

  if (fighter.bufferedAttack && tick > fighter.bufferedAttack.expiresAtTick) {
    return {
      ...fighter,
      bufferedAttack: null,
      previousInput: input,
    };
  }

  return {
    ...fighter,
    previousInput: input,
  };
}

export function canStartAttack(
  fighter: FighterCoreState,
  attackType: AttackType,
): AttackDefinition | null {
  if (fighter.state === "DEFEATED") return null;
  if (fighter.hitstunFrames > 0 || fighter.blockstunFrames > 0) return null;

  const def = getAttackDefinition(fighter.element, attackType);
  if (!def) return null;

  if (fighter.energy < def.energyCost) return null;
  if (attackType === "special" && fighter.specialCooldownFrames > 0) return null;

  if (fighter.activeAttack) {
    // Only allow combo cancels after the current attack has connected and declares a valid cancel route
    if (
      !fighter.activeAttack.hasConnected ||
      !fighter.activeAttack.definition.cancelInto.includes(attackType)
    ) {
      return null;
    }
  }

  return def;
}

export function startAttackOnFighter(
  fighter: FighterCoreState,
  definition: AttackDefinition,
  instanceId: number,
): FighterCoreState {
  const activeAttack: ActiveAttackState = {
    instanceId,
    definition,
    frame: 0,
    hasConnected: false,
    projectileSpawned: false,
  };

  const nextState =
    definition.type === "ultimate"
      ? "ULTIMATE"
      : definition.type === "special"
        ? "SPECIAL_ATTACK"
        : "ATTACKING";

  return {
    ...fighter,
    state: nextState,
    isBlocking: false,
    energy: clamp(fighter.energy - definition.energyCost, 0, fighter.maxEnergy),
    specialCooldownFrames:
      definition.type === "special" ? SPECIAL_COOLDOWN_FRAMES : fighter.specialCooldownFrames,
    activeAttack,
    bufferedAttack: null,
    transform: {
      ...fighter.transform,
      // Stop horizontal walk speed when initiating a grounded attack; preserve momentum on jump attacks
      velocityX: fighter.grounded ? 0 : fighter.transform.velocityX,
    },
  };
}

export function stepNonLocomotionPhysics(
  fighter: FighterCoreState,
  physics: FighterPhysicsConfig,
  dt: number,
): FighterCoreState {
  let velocityX = fighter.transform.velocityX;
  let velocityJump = fighter.transform.velocityJump;
  let jumpHeight = fighter.transform.jumpHeight;
  let grounded = fighter.grounded;
  let activeAttack = fighter.activeAttack;
  let state = fighter.state;

  // Apply forward dash impulse during active frames for lunging specials (e.g. Aeris Gale Dash)
  if (
    activeAttack &&
    activeAttack.definition.forwardLungeSpeed &&
    isAttackInActiveWindow(activeAttack.definition, activeAttack.frame)
  ) {
    const dir = fighter.facing === "right" ? 1 : -1;
    velocityX = dir * activeAttack.definition.forwardLungeSpeed;
  } else if (grounded && velocityX !== 0) {
    const decel = KNOCKBACK_GROUND_DECEL * dt;
    if (Math.abs(velocityX) <= decel) {
      velocityX = 0;
    } else {
      velocityX -= Math.sign(velocityX) * decel;
    }
  }

  const nextX = fighter.transform.x + velocityX * dt;

  if (!grounded) {
    velocityJump -= physics.gravity * dt;
    jumpHeight += velocityJump * dt;

    if (jumpHeight <= 0) {
      jumpHeight = 0;
      velocityJump = 0;
      grounded = true;
      // Landing cancels an aerial normal attack cleanly so Jump -> Heavy -> Special links feel crisp
      if (activeAttack && activeAttack.definition.type !== "special") {
        activeAttack = null;
        velocityX = 0;
        if (state === "ATTACKING") {
          state = "IDLE";
        }
      }
    }
  }

  return {
    ...fighter,
    grounded,
    activeAttack,
    state,
    transform: {
      ...fighter.transform,
      x: nextX,
      jumpHeight,
      velocityX,
      velocityJump,
    },
  };
}

export function advanceFighterCombatTimers(
  fighter: FighterCoreState,
  input: PlayerInput,
  tick: number,
  nextAttackInstanceId: number,
  matchEnded: boolean,
): { fighter: FighterCoreState; nextAttackInstanceId: number; handledByCombat: boolean } {
  let current: FighterCoreState = {
    ...fighter,
    specialCooldownFrames: Math.max(0, fighter.specialCooldownFrames - 1),
  };

  current = captureBufferedAttack(current, input, tick);

  if (current.state === "DEFEATED") {
    return { fighter: current, nextAttackInstanceId, handledByCombat: true };
  }

  if (current.hitstunFrames > 0) {
    const remaining = current.hitstunFrames - 1;
    if (remaining === 0) {
      return {
        fighter: {
          ...current,
          hitstunFrames: 0,
          comboCountReceived: 0,
          state: current.grounded ? "IDLE" : "JUMPING",
        },
        nextAttackInstanceId,
        handledByCombat: false,
      };
    }
    return {
      fighter: {
        ...current,
        hitstunFrames: remaining,
      },
      nextAttackInstanceId,
      handledByCombat: true,
    };
  }

  if (current.blockstunFrames > 0) {
    const remaining = current.blockstunFrames - 1;
    if (remaining === 0) {
      return {
        fighter: {
          ...current,
          blockstunFrames: 0,
          isBlocking: input.block && current.grounded,
          state: input.block && current.grounded ? "BLOCKING" : "IDLE",
        },
        nextAttackInstanceId,
        handledByCombat: input.block && current.grounded,
      };
    }
    return {
      fighter: {
        ...current,
        blockstunFrames: remaining,
        isBlocking: true,
        state: "BLOCKING",
      },
      nextAttackInstanceId,
      handledByCombat: true,
    };
  }

  if (current.activeAttack) {
    // Check combo cancel window on connected attacks
    if (!matchEnded && current.bufferedAttack) {
      const cancelDef = canStartAttack(current, current.bufferedAttack.type);
      if (cancelDef) {
        const started = startAttackOnFighter(current, cancelDef, nextAttackInstanceId);
        return {
          fighter: started,
          nextAttackInstanceId: nextAttackInstanceId + 1,
          handledByCombat: true,
        };
      }
    }

    const nextFrame = current.activeAttack.frame + 1;
    if (nextFrame >= getAttackTotalFrames(current.activeAttack.definition)) {
      return {
        fighter: {
          ...current,
          activeAttack: null,
          state: current.grounded ? "IDLE" : "JUMPING",
        },
        nextAttackInstanceId,
        handledByCombat: false,
      };
    }

    return {
      fighter: {
        ...current,
        activeAttack: {
          ...current.activeAttack,
          frame: nextFrame,
        },
      },
      nextAttackInstanceId,
      handledByCombat: true,
    };
  }

  // Actionable neutral state: check buffered attack initiation first (unless holding block on ground)
  if (!matchEnded && current.bufferedAttack && !(input.block && current.grounded)) {
    const def = canStartAttack(current, current.bufferedAttack.type);
    if (def) {
      const started = startAttackOnFighter(current, def, nextAttackInstanceId);
      return {
        fighter: started,
        nextAttackInstanceId: nextAttackInstanceId + 1,
        handledByCombat: true,
      };
    }
  }

  // Blocking stance while grounded
  if (!matchEnded && input.block && current.grounded) {
    return {
      fighter: {
        ...current,
        state: "BLOCKING",
        isBlocking: true,
        transform: {
          ...current.transform,
          velocityX: 0,
        },
      },
      nextAttackInstanceId,
      handledByCombat: true,
    };
  }

  return {
    fighter: {
      ...current,
      isBlocking: false,
    },
    nextAttackInstanceId,
    handledByCombat: false,
  };
}

export interface HitImpactParams {
  readonly attackInstanceId: number;
  readonly attackType: AttackType;
  readonly element: FighterCoreState["element"];
  readonly damage: number;
  readonly chipDamage: number;
  readonly knockback: number;
  readonly hitstunFrames: number;
  readonly blockstunFrames: number;
  readonly hitstopFrames: number;
  readonly energyGainOnHit: number;
  readonly sourceX: number;
  readonly impactPoint: { readonly x: number; readonly y: number };
}

export function isDefenderBlockingFromSource(
  defender: FighterCoreState,
  sourceX: number,
): boolean {
  if (!defender.isBlocking || !defender.grounded || defender.state !== "BLOCKING") {
    return false;
  }
  if (sourceX > defender.transform.x) {
    return defender.facing === "right";
  }
  if (sourceX < defender.transform.x) {
    return defender.facing === "left";
  }
  return true;
}

export function applyHitToDefender(
  attacker: FighterCoreState,
  defender: FighterCoreState,
  impact: HitImpactParams,
): {
  attacker: FighterCoreState;
  defender: FighterCoreState;
  events: CombatEvent[];
  hitstopFrames: number;
} {
  const blocked = isDefenderBlockingFromSource(defender, impact.sourceX);
  const pushDir = defender.transform.x >= impact.sourceX ? 1 : -1;

  const attackerStats = getCharacterDefinition(attacker.characterId).stats;
  const defenderStats = getCharacterDefinition(defender.characterId).stats;
  const effectiveKnockback = impact.knockback * attackerStats.knockbackMultiplier;

  if (blocked) {
    const appliedDamage = Math.min(defender.health, impact.chipDamage);
    const nextHealth = Math.max(0, defender.health - appliedDamage);
    const defeated = nextHealth === 0;

    const nextAttacker: FighterCoreState = {
      ...attacker,
      energy: clamp(
        attacker.energy + Math.round(ATTACKER_BLOCK_ENERGY_GAIN * attackerStats.energyGainMultiplier),
        0,
        attacker.maxEnergy,
      ),
    };

    const nextDefender: FighterCoreState = {
      ...defender,
      health: nextHealth,
      energy: clamp(
        defender.energy + Math.round(DEFENDER_BLOCK_ENERGY_GAIN * defenderStats.energyGainMultiplier),
        0,
        defender.maxEnergy,
      ),
      blockstunFrames: defeated ? 0 : Math.max(defender.blockstunFrames, impact.blockstunFrames),
      hitstunFrames: 0,
      state: defeated ? "DEFEATED" : "BLOCKING",
      isBlocking: !defeated,
      activeAttack: null,
      lastHitByAttackId: impact.attackInstanceId,
      transform: {
        ...defender.transform,
        velocityX: pushDir * effectiveKnockback * 0.45,
      },
    };

    const events: CombatEvent[] = [
      {
        kind: "hit",
        attackerSlot: attacker.slot,
        defenderSlot: defender.slot,
        attackType: impact.attackType,
        element: impact.element,
        damage: appliedDamage,
        blocked: true,
        comboCount: 0,
        impactX: impact.impactPoint.x,
        impactY: impact.impactPoint.y,
      },
    ];

    if (defeated) {
      events.push({
        kind: "ko",
        winnerSlot: attacker.slot,
        defeatedSlot: defender.slot,
      });
    }

    return {
      attacker: nextAttacker,
      defender: nextDefender,
      events,
      hitstopFrames: Math.max(2, Math.floor(impact.hitstopFrames * 0.6)),
    };
  }

  const nextComboCount = defender.comboCountReceived + 1;
  const scaledDamage = computeComboScaledDamage(
    impact.damage,
    nextComboCount,
    attacker.characterId,
  );
  const nextHealth = Math.max(0, defender.health - scaledDamage);
  const defeated = nextHealth === 0;

  // Escalate pushback on longer combos (hit 4+) so infinite corner-less loops naturally break
  const antiInfinitePushMultiplier = nextComboCount >= 4 ? 1.55 : 1;
  const isHeavyKnockback = effectiveKnockback >= 420 || nextComboCount >= 4;

  const nextAttacker: FighterCoreState = {
    ...attacker,
    energy: clamp(
      attacker.energy + Math.round(impact.energyGainOnHit * attackerStats.energyGainMultiplier),
      0,
      attacker.maxEnergy,
    ),
  };

  const nextDefender: FighterCoreState = {
    ...defender,
    health: nextHealth,
    energy: clamp(
      defender.energy + Math.round(DEFENDER_HIT_ENERGY_GAIN * defenderStats.energyGainMultiplier),
      0,
      defender.maxEnergy,
    ),
    hitstunFrames: defeated ? 0 : impact.hitstunFrames,
    blockstunFrames: 0,
    isBlocking: false,
    activeAttack: null,
    bufferedAttack: null,
    comboCountReceived: nextComboCount,
    lastHitByAttackId: impact.attackInstanceId,
    state: defeated ? "DEFEATED" : isHeavyKnockback ? "KNOCKBACK" : "HITSTUN",
    transform: {
      ...defender.transform,
      velocityX: pushDir * effectiveKnockback * antiInfinitePushMultiplier,
    },
  };

  const events: CombatEvent[] = [
    {
      kind: "hit",
      attackerSlot: attacker.slot,
      defenderSlot: defender.slot,
      attackType: impact.attackType,
      element: impact.element,
      damage: scaledDamage,
      blocked: false,
      comboCount: nextComboCount,
      impactX: impact.impactPoint.x,
      impactY: impact.impactPoint.y,
    },
  ];

  if (defeated) {
    events.push({
      kind: "ko",
      winnerSlot: attacker.slot,
      defeatedSlot: defender.slot,
    });
  }

  return {
    attacker: nextAttacker,
    defender: nextDefender,
    events,
    hitstopFrames: defeated ? Math.max(impact.hitstopFrames, 10) : impact.hitstopFrames,
  };
}

interface PendingMeleeHit {
  readonly attackerIndex: 0 | 1;
  readonly defenderIndex: 0 | 1;
  readonly impact: HitImpactParams;
}

export function resolveMeleeHits(
  p1: FighterCoreState,
  p2: FighterCoreState,
  _arena: ArenaBoundsConfig,
): {
  fighters: readonly [FighterCoreState, FighterCoreState];
  events: CombatEvent[];
  hitstopFrames: number;
} {
  const fighters: [FighterCoreState, FighterCoreState] = [p1, p2];
  const hurtboxes: [RectBox, RectBox] = [getFighterHurtbox(p1), getFighterHurtbox(p2)];
  const hitboxes: [RectBox | null, RectBox | null] = [
    getActiveAttackHitbox(p1),
    getActiveAttackHitbox(p2),
  ];

  // Detect both directions before applying state changes so simultaneous trades resolve fairly
  const pending: PendingMeleeHit[] = [];

  for (const [attackerIndex, defenderIndex] of [
    [0, 1],
    [1, 0],
  ] as const) {
    const attacker = fighters[attackerIndex];
    const defender = fighters[defenderIndex];
    const hitbox = hitboxes[attackerIndex];
    const hurtbox = hurtboxes[defenderIndex];

    if (!hitbox || !attacker.activeAttack) continue;
    if (defender.state === "DEFEATED") continue;
    if (attacker.activeAttack.hasConnected) continue;
    if (defender.lastHitByAttackId === attacker.activeAttack.instanceId) continue;

    if (boxesOverlap(hitbox, hurtbox)) {
      const def = attacker.activeAttack.definition;
      pending.push({
        attackerIndex,
        defenderIndex,
        impact: {
          attackInstanceId: attacker.activeAttack.instanceId,
          attackType: def.type,
          element: attacker.element,
          damage: def.damage,
          chipDamage: def.chipDamage,
          knockback: def.knockback,
          hitstunFrames: def.hitstunFrames,
          blockstunFrames: def.blockstunFrames,
          hitstopFrames: def.hitstopFrames,
          energyGainOnHit: def.energyGainOnHit,
          sourceX: attacker.transform.x,
          impactPoint: getOverlapCenter(hitbox, hurtbox),
        },
      });
    }
  }

  const events: CombatEvent[] = [];
  let maxHitstop = 0;

  for (const hit of pending) {
    const currentAttacker = fighters[hit.attackerIndex];
    const currentDefender = fighters[hit.defenderIndex];

    const attackerWithConnected: FighterCoreState = currentAttacker.activeAttack
      ? {
          ...currentAttacker,
          activeAttack: {
            ...currentAttacker.activeAttack,
            hasConnected: true,
          },
        }
      : currentAttacker;

    const result = applyHitToDefender(attackerWithConnected, currentDefender, hit.impact);
    fighters[hit.attackerIndex] = result.attacker;
    fighters[hit.defenderIndex] = result.defender;
    events.push(...result.events);
    maxHitstop = Math.max(maxHitstop, result.hitstopFrames);
  }

  return {
    fighters: [fighters[0], fighters[1]],
    events,
    hitstopFrames: maxHitstop,
  };
}
