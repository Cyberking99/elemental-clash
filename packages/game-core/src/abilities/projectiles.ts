import type { ArenaBoundsConfig } from "@elemental-clash/shared";
import { applyHitToDefender } from "../combat/combatSystem.js";
import {
  boxesOverlap,
  getFighterHurtbox,
  getOverlapCenter,
  getProjectileHitbox,
} from "../combat/hitboxes.js";
import type { CombatEvent, ProjectileEntity } from "../types/combat.js";
import type { FighterCoreState } from "../types/fighter.js";

export function spawnProjectilesForFighters(
  p1: FighterCoreState,
  p2: FighterCoreState,
  existingProjectiles: readonly ProjectileEntity[],
  nextAttackInstanceId: number,
): {
  fighters: readonly [FighterCoreState, FighterCoreState];
  projectiles: ProjectileEntity[];
  events: CombatEvent[];
  nextAttackInstanceId: number;
} {
  const fighters: [FighterCoreState, FighterCoreState] = [p1, p2];
  const projectiles: ProjectileEntity[] = [...existingProjectiles];
  const events: CombatEvent[] = [];
  let nextId = nextAttackInstanceId;

  for (let idx = 0; idx < 2; idx += 1) {
    const fighter = fighters[idx]!;
    const active = fighter.activeAttack;
    if (!active || active.projectileSpawned || !active.definition.projectile) {
      continue;
    }

    if (active.frame >= active.definition.startupFrames) {
      const spec = active.definition.projectile;
      const dir = fighter.facing === "right" ? 1 : -1;
      const spawnX = fighter.transform.x + dir * spec.spawnOffsetX;
      const spawnY = fighter.transform.jumpHeight + spec.spawnOffsetY;

      projectiles.push({
        id: nextId,
        ownerSlot: fighter.slot,
        element: spec.element,
        attackId: active.definition.id,
        x: spawnX,
        y: spawnY,
        width: spec.width,
        height: spec.height,
        velocityX: dir * spec.speed,
        distanceTraveled: 0,
        maxRange: spec.maxRange,
        damage: active.definition.damage,
        chipDamage: active.definition.chipDamage,
        knockback: active.definition.knockback,
        hitstunFrames: active.definition.hitstunFrames,
        blockstunFrames: active.definition.blockstunFrames,
        hitstopFrames: active.definition.hitstopFrames,
        energyGainOnHit: active.definition.energyGainOnHit,
        isUltimate: Boolean(spec.isUltimate),
      });

      events.push({
        kind: "projectile-spawn",
        ownerSlot: fighter.slot,
        element: spec.element,
        x: spawnX,
        y: spawnY,
      });

      fighters[idx] = {
        ...fighter,
        activeAttack: {
          ...active,
          projectileSpawned: true,
        },
      };
      nextId += 1;
    }
  }

  return {
    fighters: [fighters[0], fighters[1]],
    projectiles,
    events,
    nextAttackInstanceId: nextId,
  };
}

export function stepProjectiles(
  projectiles: readonly ProjectileEntity[],
  p1: FighterCoreState,
  p2: FighterCoreState,
  arena: ArenaBoundsConfig,
  dt: number,
): {
  fighters: readonly [FighterCoreState, FighterCoreState];
  projectiles: ProjectileEntity[];
  events: CombatEvent[];
  hitstopFrames: number;
} {
  if (projectiles.length === 0) {
    return {
      fighters: [p1, p2],
      projectiles: [],
      events: [],
      hitstopFrames: 0,
    };
  }

  // Advance positions & drop out-of-range / out-of-bounds projectiles
  const moved: ProjectileEntity[] = [];
  for (const proj of projectiles) {
    const stepX = proj.velocityX * dt;
    const nextX = proj.x + stepX;
    const nextDist = proj.distanceTraveled + Math.abs(stepX);

    if (
      nextDist > proj.maxRange ||
      nextX < arena.leftBound - 80 ||
      nextX > arena.rightBound + 80
    ) {
      continue;
    }

    moved.push({
      ...proj,
      x: nextX,
      distanceTraveled: nextDist,
    });
  }

  // Projectile vs projectile clash cancellation
  const cancelledIds = new Set<number>();
  for (let i = 0; i < moved.length; i += 1) {
    const a = moved[i]!;
    if (cancelledIds.has(a.id)) continue;
    for (let j = i + 1; j < moved.length; j += 1) {
      const b = moved[j]!;
      if (cancelledIds.has(b.id) || a.ownerSlot === b.ownerSlot) continue;
      if (boxesOverlap(getProjectileHitbox(a), getProjectileHitbox(b))) {
        // Ultimate projectiles crush normal projectiles while continuing forward
        if (a.isUltimate && !b.isUltimate) {
          cancelledIds.add(b.id);
        } else if (b.isUltimate && !a.isUltimate) {
          cancelledIds.add(a.id);
          break;
        } else {
          cancelledIds.add(a.id);
          cancelledIds.add(b.id);
          break;
        }
      }
    }
  }

  const fighters: [FighterCoreState, FighterCoreState] = [p1, p2];
  const remaining: ProjectileEntity[] = [];
  const events: CombatEvent[] = [];
  let maxHitstop = 0;

  for (const proj of moved) {
    if (cancelledIds.has(proj.id)) {
      continue;
    }

    const attackerIndex: 0 | 1 = proj.ownerSlot === "p1" ? 0 : 1;
    const defenderIndex: 0 | 1 = attackerIndex === 0 ? 1 : 0;
    const defender = fighters[defenderIndex];

    if (defender.state === "DEFEATED") {
      remaining.push(proj);
      continue;
    }

    const projBox = getProjectileHitbox(proj);
    const defenderBox = getFighterHurtbox(defender);

    if (boxesOverlap(projBox, defenderBox)) {
      const result = applyHitToDefender(fighters[attackerIndex], defender, {
        attackInstanceId: proj.id,
        attackType: proj.isUltimate ? "ultimate" : "special",
        element: proj.element,
        damage: proj.damage,
        chipDamage: proj.chipDamage,
        knockback: proj.knockback,
        hitstunFrames: proj.hitstunFrames,
        blockstunFrames: proj.blockstunFrames,
        hitstopFrames: proj.hitstopFrames,
        energyGainOnHit: proj.energyGainOnHit,
        sourceX: proj.x,
        impactPoint: getOverlapCenter(projBox, defenderBox),
      });

      fighters[attackerIndex] = result.attacker;
      fighters[defenderIndex] = result.defender;
      events.push(...result.events);
      maxHitstop = Math.max(maxHitstop, result.hitstopFrames);
      // Projectile is consumed on impact
      continue;
    }

    remaining.push(proj);
  }

  return {
    fighters: [fighters[0], fighters[1]],
    projectiles: remaining,
    events,
    hitstopFrames: maxHitstop,
  };
}
